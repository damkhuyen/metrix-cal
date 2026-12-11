#!/usr/bin/env python3
import json
import sys

path = sys.argv[1] if len(sys.argv) > 1 else "data/grabb_v10_bundle.json"
with open(path, "r", encoding="utf-8") as handle:
    data = json.load(handle)

required_model_keys = {"id", "mk", "md", "tr", "ur"}
for index, model in enumerate(data["models"]):
    missing = required_model_keys - set(model)
    if missing:
        raise SystemExit(f"Model {index} missing: {sorted(missing)}")
    if not model["mk"].strip() or not model["md"].strip():
        raise SystemExit(f"Model {index} has blank maker or model")

makers = len({model["mk"] for model in data["models"]})
print(f"VALID: {len(data['models'])} models, {makers} makers")
