# TRISFLIX

Web xem phim phong cách streaming (dark mode đỏ/đen).

- **Frontend**: React 18 + Vite + Tailwind + Framer Motion, cài được như app (PWA).
- **Backend**: Express + SQLite (`node:sqlite`), đăng nhập JWT.
- **Phim**: chỉ lấy từ nguồn công khai — Internet Archive (public domain / giấy phép mở) và phim mở Blender (CC BY).

## Chạy thử trên máy

```bash
npm run install:all
npm run dev        # web ở http://localhost:5173
```

## Deploy Render

New + → Blueprint → chọn repo (dùng `render.yaml`).

## Biến môi trường (tuỳ chọn)

| Biến | Ý nghĩa |
|------|---------|
| `JWT_SECRET` | khóa đăng nhập (Render tự sinh) |
| `ARCHIVE_SYNC=false` | tắt tự lấy phim từ Internet Archive (chỉ còn 4 phim Blender) |
| `ARCHIVE_PER_GENRE` | số phim mỗi thể loại (mặc định 40) |
| `SQLITE_DB_PATH` | đường dẫn file database |

Lưu ý: gói Render miễn phí xóa database khi khởi động lại → tài khoản/danh sách có thể mất; phim tự lấy lại.

## Đóng gói APK

Xem bản PWA đã deploy → https://www.pwabuilder.com → nhập link → Package for stores → Android.
