#!/usr/bin/env python3
"""Update and validate the PWA catalog bundle."""

import argparse
import json
import sys
import urllib.request
from collections import Counter
from pathlib import Path


def read_json(path):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def download_json(url):
    request = urllib.request.Request(url, headers={"User-Agent": "GRABB-Catalog-Updater/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def category_group(category):
    value = str(category or "").lower()
    if "moisture" in value:
        return "moisture"
    if "indicator" in value or "terminal" in value or "plc" in value or "transmitter" in value:
        return "indicator"
    if "analytical" in value or "semi-micro" in value or "micro" in value:
        return "analytical"
    if "precision" in value or "laboratory" in value or "milligram" in value:
        return "precision"
    if "crane" in value or "hanging" in value or "dynamometer" in value or "force" in value:
        return "crane"
    if "medical" in value or "healthcare" in value or "body" in value:
        return "medical"
    if "counting" in value:
        return "counting"
    if "retail" in value or "price" in value or "label" in value or "barcode" in value or "pos" in value:
        return "retail"
    if "pocket" in value or "kitchen" in value or "compact" in value:
        return "pocket"
    return "industrial"


def compact_model(record, index):
    if "md" in record:
        record = dict(record)
        record.setdefault("id", f"GRB-MOD-{index:05d}")
        record.setdefault("pt", category_group(record.get("ct")))
        record.setdefault("tr", "1A")
        return record

    maker = record.get("Manufacturer") or record.get("maker") or record.get("mk") or ""
    model = record.get("Exact Model / SKU") or record.get("model") or record.get("sku") or record.get("md") or ""
    if not maker or not model:
        return None

    tier = record.get("Verification Tier") or record.get("tier") or "Tier 1A"
    sop_id = record.get("Linked SOP ID") or record.get("sop") or record.get("sp")
    category = record.get("Equipment Category") or record.get("category") or record.get("ct") or "Industrial scale"
    url = record.get("Official Source URL") or record.get("url") or record.get("ur") or ""
    evidence = record.get("Evidence / Notes") or record.get("notes") or record.get("ev") or ""

    return {
        "id": record.get("Model Record ID") or record.get("id") or f"GRB-MOD-{index:05d}",
        "mk": maker,
        "og": record.get("Origin / Segment") or record.get("origin") or "",
        "fm": record.get("Product Family") or record.get("family") or "",
        "md": model,
        "an": record.get("Article / Material No.") or record.get("article_no") or "",
        "ct": category,
        "pt": category_group(category),
        "cp": record.get("Capacity (Max)") or record.get("capacity") or "",
        "rd": record.get("Readability (d)") or record.get("readability") or "",
        "de": record.get("Verification Interval (d / e / Class)") or record.get("division_de") or "",
        "pn": record.get("Pan / Platform Size") or record.get("pan_size") or "",
        "cl": record.get("Calibration Type") or record.get("cal_type") or "",
        "cw": record.get("Recommended Cal Weight (OIML)") or record.get("cal_weight") or "",
        "tr": "1A" if "1A" in str(tier) or "OEM" in str(tier) else "1B",
        "sp": sop_id,
        "ur": url,
        "ev": evidence,
    }


def extract_records(document):
    if isinstance(document, list):
        return document
    if not isinstance(document, dict):
        return []
    for key in ("model_sku_master", "models", "big4_pdf_skus", "records", "skus"):
        if isinstance(document.get(key), list):
            return document[key]
    return []


def compact_sop(sop):
    return {
        "id": sop.get("SOP ID"),
        "mk": sop.get("Manufacturer"),
        "fm": sop.get("Product Family / Firmware"),
        "mc": sop.get("Model Count"),
        "ams": sop.get("Applicable Models / SKUs"),
        "pre": sop.get("Pre-Cal Checklist & Hardware Lock"),
        "cw": sop.get("Recommended Cal Weight & OIML Class"),
        "seq": sop.get("Exact Key Entry Sequence"),
        "steps": sop.get("Step-by-Step Key-by-Key SOP (Phím bấm → Màn hình → Hành động)"),
        "exit": sop.get("Save, Exit & Sealed Procedure") or sop.get("Save, Exit & Re-Seal Procedure"),
        "post": sop.get("Post-Cal Verification & Troubleshooting"),
    }


def validate_bundle(bundle):
    required = {"models", "sops", "makers", "categories", "passcodes", "errors", "cn_keys", "glossary", "oiml"}
    missing = required - set(bundle)
    if missing:
        raise ValueError(f"Bundle missing sections: {', '.join(sorted(missing))}")
    if not bundle["models"]:
        raise ValueError("Bundle has no models")
    if bundle["models"][0].get("mk") is None:
        raise ValueError("Model records are missing maker field 'mk'")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", required=True)
    parser.add_argument("--master")
    parser.add_argument("--source-manifest")
    parser.add_argument("--source-url", action="append", default=[], help="Remote JSON catalog URL")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    bundle = read_json(args.base)
    records = []

    if args.master:
        master = read_json(args.master)
        master_records = extract_records(master)
        if master_records:
            records.extend(master_records)

        if isinstance(master.get("metadata"), dict):
            bundle["meta"].update(master["metadata"])

    urls = list(args.source_url)
    if args.source_manifest:
        manifest = read_json(args.source_manifest)
        for source in manifest.get("sources", []):
            if source.get("enabled", True) and source.get("url"):
                urls.append(source["url"])

    for url in urls:
        try:
            document = download_json(url)
        except Exception as exc:
            print(f"WARNING: source unavailable {url}: {exc}", file=sys.stderr)
            continue
        records.extend(extract_records(document))

    if records:
        existing = {str(m.get("md", "")).strip().lower(): m for m in bundle["models"]}
        next_id = max(
            (int(str(m.get("id", "")).rsplit("-", 1)[-1]) for m in bundle["models"] if str(m.get("id", "")).rsplit("-", 1)[-1].isdigit()),
            default=0,
        )
        for record in records:
            compact = compact_model(record, next_id + 1)
            if not compact:
                continue
            key = str(compact["md"]).strip().lower()
            if key not in existing:
                next_id += 1
                compact["id"] = f"GRB-MOD-{next_id:05d}"
                existing[key] = compact
                bundle["models"].append(compact)
            else:
                existing[key].update({k: v for k, v in compact.items() if v not in ("", None)})

    makers = Counter(model["mk"] for model in bundle["models"] if model.get("mk"))
    categories = Counter(model["ct"] for model in bundle["models"] if model.get("ct"))
    bundle["makers"] = sorted(makers.items(), key=lambda item: (-item[1], item[0]))
    bundle["categories"] = sorted(categories.items(), key=lambda item: (-item[1], item[0]))
    bundle["meta"]["total_records"] = len(bundle["models"])
    bundle["meta"]["total_manufacturers"] = len(makers)
    bundle["meta"]["last_updated"] = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()

    validate_bundle(bundle)
    with open(args.out, "w", encoding="utf-8") as handle:
        json.dump(bundle, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print(f"Updated bundle: {len(bundle['models'])} models, {len(makers)} makers")


if __name__ == "__main__":
    main()
