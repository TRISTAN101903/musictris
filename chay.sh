#!/data/data/com.termux/files/usr/bin/env bash
# Chạy lại MUNICTRIS: tắt bản cũ đang giữ cổng, cài thư viện nếu thiếu, rồi chạy.
# Dùng:  bash chay.sh        (hoặc: bash chay.sh sync  để lấy lại nhạc thật rồi chạy)

cd "$(dirname "$0")" || exit 1

echo "==> Tắt tiến trình cũ (nếu có)..."
# Không phụ thuộc pkill/fuser (Termux thường chưa cài): dùng ps + kill
me=$$
for pid in $(ps -ef 2>/dev/null | grep -E "node|tsx|vite" | grep -v grep | awk '{print $2}'); do
  [ "$pid" != "$me" ] && kill -9 "$pid" 2>/dev/null
done
sleep 1

if [ ! -f .env ]; then
  echo "==> Tạo .env từ mẫu"
  cp .env.example .env
  secret=$(python3 -c "import secrets;print(secrets.token_hex(32))" 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  sed -i "s/replace_with_a_long_random_64_char_secret_string/$secret/" .env
fi

if [ ! -d backend/node_modules ] || [ ! -d frontend/node_modules ]; then
  echo "==> Cài thư viện (lần đầu, cần mạng)..."
  npm run install:all || { echo "Cài thư viện lỗi"; exit 1; }
fi

if [ "$1" = "sync" ]; then
  echo "==> Lấy nhạc thật..."
  npm run sync
fi

echo "==> Chạy MUNICTRIS. Mở Chrome: http://localhost:5173"
exec npm run dev
