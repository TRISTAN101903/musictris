# Hướng dẫn cài đặt, chạy và đẩy MUNICTRIS lên GitHub bằng Termux

## 1. Cài đặt môi trường trên Termux

Mở ứng dụng **Termux** trên Android và chạy các lệnh sau:

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git unzip python
```

Kiểm tra phiên bản Node.js (khuyến nghị >= 22.13 để có sẵn `node:sqlite`):

```bash
node -v
```

*(Tùy chọn nếu muốn giải mã mọi định dạng audio/video phía server)*:
```bash
pkg install -y ffmpeg
```

## 2. Giải nén & chạy MUNICTRIS trên Termux

```bash
# Di chuyển tới file ZIP bạn đã tải (ví dụ Downloads)
cp ~/storage/downloads/MUNICTRIS_SOURCE_CODE.zip ~
# (Nếu chưa cấp quyền storage cho Termux, chạy: termux-setup-storage)

unzip MUNICTRIS_SOURCE_CODE.zip
cd MUNICTRIS

cp .env.example .env
# Đổi JWT_SECRET trong .env:
python3 -c "import secrets,pathlib; p=pathlib.Path('.env'); t=p.read_text().replace('replace_with_a_long_random_64_char_secret_string', secrets.token_hex(32)); p.write_text(t)"

npm run install:all
npm run db:seed
npm run dev
```

Mở trình duyệt Chrome trên điện thoại và truy cập: `http://localhost:5173` (hoặc build production `npm run build && npm start` tại `http://localhost:4000`).

## 2b. Nhạc thật trên Termux

Cần có mạng. Server tự lấy nhạc thật khi khởi động (30–60 giây lần đầu); hoặc chạy tay `npm run sync`. Chi tiết: [REAL_MUSIC.md](REAL_MUSIC.md). Sửa giao diện trực tiếp bằng `nano frontend/src/...`, Vite tự tải lại.

## 3. Đưa dự án MUNICTRIS lên GitHub bằng Termux

**Quan trọng:** Đảm bảo bạn không commit `.env` hoặc dữ liệu database cục bộ (`.gitignore` đã tự động loại trừ sẵn).

```bash
cd ~/MUNICTRIS

# 1. Khởi tạo Git
git init
git branch -M main

# 2. Cấu hình danh tính Git của bạn
git config user.name "NM TRISTAN"
git config user.email "your_github_email@example.com"

# 3. Kiểm tra lại file chuẩn bị commit (tuyệt đối không có .env hay node_modules)
git status

# 4. Commit lần đầu
git add .
git commit -m "feat: initial MUNICTRIS music streaming platform"

# 5. Tạo repository trống trên GitHub (ví dụ: https://github.com/<username>/MUNICTRIS.git)
#    Sau đó kết nối remote và push bằng Personal Access Token (PAT) hoặc GitHub CLI (pkg install gh)
git remote add origin https://github.com/<username>/MUNICTRIS.git
git push -u origin main
```

Khi Git hỏi password trên HTTPS, hãy dán **GitHub Personal Access Token (PAT)** có quyền `repo` (không dùng mật khẩu tài khoản GitHub). Hoặc cài `pkg install gh && gh auth login` để đăng nhập nhanh bằng trình duyệt.
