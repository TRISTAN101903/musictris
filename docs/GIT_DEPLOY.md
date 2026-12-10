# Sửa trên Termux và deploy bằng Git

## 1. Sửa trực tiếp trên Termux
```bash
pkg install -y nano git
cd ~/MUNICTRIS
nano frontend/src/pages/HomePage.tsx     # lưu: Ctrl+O, Enter; thoát: Ctrl+X
```
Khi `bash chay.sh` đang chạy, Vite tự tải lại trang mỗi lần bạn lưu file frontend. Sửa file backend thì tsx tự khởi động lại.

## 2. Đẩy lên GitHub
Lần đầu:
```bash
cd ~/MUNICTRIS
git init && git branch -M main
git config user.name "Tên của bạn"
git config user.email "email@github"
git add . && git commit -m "MUNICTRIS: nhạc thật + giao diện mới"
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main      # mật khẩu = Personal Access Token (quyền repo)
```
Những lần sau:
```bash
git add . && git commit -m "mô tả thay đổi" && git push
```
`.gitignore` đã loại `.env`, `node_modules`, database. Không đưa token/secret vào code.

## 3. Deploy lên Render (miễn phí)
1. Render > New > **Blueprint** > chọn repo (đọc `render.yaml`), hoặc New > Web Service với:
   - Build: `npm install --include=dev --prefix backend && npm install --include=dev --prefix frontend && npm run build`
   - Start: `NODE_ENV=production npm start`
   - Biến môi trường: `NODE_VERSION=22.13.0`, `JWT_SECRET=<chuỗi ngẫu nhiên dài>`
2. Mỗi lần `git push`, Render tự build và deploy lại.

Lưu ý bản miễn phí:
- Ổ đĩa không lưu lâu dài: mỗi lần deploy hoặc khởi động lại, database SQLite về trạng thái ban đầu (tài khoản, playlist đã tạo sẽ mất). Nhạc thật được lấy lại tự động khi khởi động (khoảng 1 phút). Muốn giữ dữ liệu thì dùng Postgres (`DB_CLIENT=postgres`, cài `pg`) hoặc gói trả phí có disk.
- Dịch vụ ngủ sau một thời gian không dùng, lần mở đầu sẽ chậm.
- Dùng công khai để kiếm tiền thì cần giấy phép nhạc riêng (xem REAL_MUSIC.md).
