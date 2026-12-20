# LocketGold — trankhoadiem99er

Bản giao diện Locket Gold đã làm sạch: **không còn bất kỳ link / tên miền / tên người của bản gốc**, chỉ còn link của bạn.

## 1. Trong gói này có gì

Toàn bộ **phần front-end** (những gì trình duyệt tải về):

- 4 trang HTML:
  - `index.html` — trang chủ (bảng giá, cam kết, form cài lại DNS, tra cứu đơn)
  - `install-guide.html` — hướng dẫn cài đặt DNS
  - `ket-ban.html` — kết bạn (form treo link + bộ lọc tìm kiếm)
  - `tuy-chinh.html` — tuỳ chỉnh Khung Widget / Caption / Photobooth
- 6 file CSS + 6 file JS trong `public/css`, `public/js`
- Toàn bộ ảnh/icon/logo đã tải về nằm trong `public/assets` (không gọi ra server nào khác)
- Hiệu ứng: theme Noel, confetti, âm thanh, responsive mobile

Tổng dung lượng khoảng 35MB.

## 2. Đã dọn những gì

- Toàn bộ ảnh sticker / khung / caption / background: tải về máy, nén lại, nhúng thẳng vào `public/assets/remote/` → web chạy offline vẫn đủ ảnh, không phụ thuộc server ai
- Xoá sạch tên miền cũ, thay bằng `trankhoadiem99er.github.io`
- Liên hệ: Telegram `https://t.me/trankhoadiem99er`, TikTok `https://www.tiktok.com/@trankhoadiem99er`
- Bỏ toàn bộ Zalo, bỏ danh sách bạn bè mẫu và phần đánh giá của người khác
- Xoá metadata trong file ảnh (phần chứa tên phần mềm tạo ảnh)
- Google Fonts giữ nguyên như bạn nói

## 3. Cách chạy thử

Cách 1 — mở trực tiếp: double-click `index.html`.

Cách 2 — chạy như web server thật (khuyến nghị):

```bash
python3 -m http.server 8000
# rồi mở http://localhost:8000
```

## 4. Đưa lên GitHub Pages

1. Tạo repo tên `trankhoadiem99er.github.io`
2. Upload **toàn bộ file trong zip ra thư mục gốc** (`index.html` phải nằm ngay gốc, không nằm trong thư mục con)
3. Vào Settings → Pages → Branch: `main` / thư mục `/ (root)` → Save
4. Đợi khoảng 1–2 phút, mở `https://trankhoadiem99er.github.io`

## 5. Cấu trúc thư mục

```
.
├── index.html
├── install-guide.html
├── ket-ban.html
├── tuy-chinh.html
└── public/
    ├── css/      (capy-shared, customize, tkd-v2, friends, storefront, theme-noel)
    ├── js/       (capy-sound, confetti, customize, friends, storefront, support, theme-noel)
    └── assets/   (brand, home, img-locket, logos, capy-noel, gifts, apps, remote)
```

## 6. Phần back-end (chưa có)

Bản này là giao diện tĩnh. Các nút gọi API sẽ báo lỗi vì chưa có server:

| Method | Endpoint | Dùng cho |
|---|---|---|
| POST | `/api/orders/create` | Tạo đơn mua Gold |
| GET | `/api/orders/status?code=...` | Tra trạng thái đơn |
| POST | `/api/coupons/validate` | Kiểm tra mã giảm giá |
| POST | `/api/lookup` | Tra cứu thông tin khách |
| POST | `/api/reinstall` | Cài lại DNS / khôi phục |
| — | `/api/custom` | Lưu tuỳ chỉnh Khung/Caption/Photobooth |
| POST | `/ket-ban` | Đăng bài kết bạn |
| GET | `/ket-ban?q=&province=&gender=&page=N` | Lọc + phân trang |

Cần dựng back-end thì báo mình.

## 7. Ghi chú

- Không có mã độc, không keylog, không eval, không gửi dữ liệu đi đâu khác ngoài chính site.
- Muốn đổi chữ / màu / logo thì sửa trực tiếp trong file HTML và `public/css`.
