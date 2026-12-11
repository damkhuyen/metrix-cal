# GRABB Cal Pro V10 — Web App PWA (Offline-First)

Ứng dụng Web chuẩn **PWA (Progressive Web App)** đóng gói trọn vẹn bộ dữ liệu **GRABB Electronic Scale Model Master V10** để kỹ thuật viên hiệu chuẩn cân điện tử tra cứu tức thì trên **điện thoại (iOS/Android), máy tính bảng và PC/Laptop**, hoạt động **100% không cần Internet** sau lần mở đầu tiên.

## Tính năng tích hợp
- **Tra cứu nhanh 4.118 Model / 121 Hãng (100% PDF & 100% Specs):** Tìm không dấu siêu nhanh theo model, hãng, mã đặt hàng, mã SOP; lọc theo hãng, nhóm cân, Tier 1A/1B và danh sách đã lưu (`★`).
- **Bộ 315 SOP Chi tiết Từng Phím Bấm:** Hiển thị trực tiếp ngay trong từng model kèm **nút phím bấm trực quan (`[ZERO]`, `[TARE]`, `[#]`, `[FUNC]`)**, **checklist tick từng bước ngoài hiện trường** (tự lưu tiến độ), và nút **In SOP khổ A4**.
- **30 Passcode & Mã Service vào Cal nhanh:** Kèm nút copy 1 chạm.
- **22 Mã Lỗi thực chiến & cách xử lý:** Tra nhanh mã lỗi hiển thị trên màn hình cân (`Err 01`, `OL`, `Lo`, `CAL E`, `AdC`...).
- **Từ điển 18 Phím Tiếng Trung (`去皮`, `置零`, `标定`...) + 28 Thuật ngữ EN-VN.**
- **Công cụ Tính Quả Chuẩn OIML (R76 / R111):** Tự tính độ phân giải `n = Max/d`, cấp quả chuẩn (`E2/F1/F2/M1`), quả Span khuyến nghị, tải lệch góc `1/3 Max` và sai số tham khảo.
- **Offline 100% (Service Worker):** Tự động lưu toàn bộ `data/grabb_v10_bundle.json` (~2 MB) vào cache thiết bị.

## Cách triển khai lên Web miễn phí (30 giây)
Thư mục này là ứng dụng tĩnh thuần (`HTML + CSS + JS + JSON`), **không cần backend, không cần build**:
1. **Cloudflare Pages / Netlify Drop:** Kéo thả trực tiếp thư mục `grabb-cal-pwa/` lên [app.netlify.com/drop](https://app.netlify.com/drop) hoặc Cloudflare Pages → có ngay link `https://...` chuẩn HTTPS để cài PWA lên iPhone/Android!
2. **Vercel / GitHub Pages:** Đẩy thư mục lên repo GitHub và bật GitHub Pages hoặc kết nối Vercel.
3. **Chạy thử nội bộ trên máy tính:**
   ```bash
   python3 -m http.server 8080
   ```
   Sau đó mở trình duyệt vào `http://localhost:8080`.

## Cách cài như App trên điện thoại
- **Android (Chrome):** Mở link web → bấm nút **`+ Cài App`** ở góc trên hoặc Menu `⋮` → **Cài đặt ứng dụng**.
- **iPhone / iPad (Safari):** Mở link web → bấm nút **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.

## Cập nhật catalog tự động

GitHub Action `.github/workflows/update-catalog.yml` chạy mỗi thứ Hai lúc 03:00 UTC hoặc khi bấm **Run workflow**.

- Nguồn mặc định: `01_Data_Master/GRABB_Electronic_Scale_Model_Master_V10_COMPLETE.json`
- Nguồn bổ sung: thêm URL JSON vào `data/update_sources.json`
- Mỗi URL phải trả về:
  - danh sách model trực tiếp, hoặc
  - object có một trong các khóa `model_sku_master`, `models`, `big4_pdf_skus`, `records`, `skus`.
- Script tự bỏ model trùng theo maker + model, bổ sung model mới và cập nhật số liệu maker/model.
- GitHub Actions chỉ commit khi bundle thực sự thay đổi.

Chạy thủ công:

```bash
cd 03_PWA_Source
python3 scripts/update_catalog.py \
  --base data/grabb_v10_bundle.json \
  --master ../01_Data_Master/GRABB_Electronic_Scale_Model_Master_V10_COMPLETE.json \
  --source-manifest data/update_sources.json \
  --out data/grabb_v10_bundle.json
python3 scripts/validate_catalog.py data/grabb_v10_bundle.json
```
