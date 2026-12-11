#!/data/data/com.termux/files/usr/bin/bash
# Cập nhật app từ file zip mới tải về rồi đẩy lên GitHub (Render tự build lại).
# Dùng:  bash capnhat.sh            (tự tìm file zip mới nhất trong Downloads)
#        bash capnhat.sh "Ghi chu"  (đặt tên cho lần cập nhật)
set -e
DL="$HOME/storage/downloads"
ZIP=$(ls -t "$DL"/MUNICTRIS_SOURCE_CODE*.zip 2>/dev/null | head -n 1)
if [ -z "$ZIP" ]; then
  echo "Không thấy file MUNICTRIS_SOURCE_CODE*.zip trong Downloads."
  echo "Chạy 'termux-setup-storage' một lần, rồi tải file zip về lại."
  exit 1
fi
echo "Dùng file: $ZIP"
cd "$HOME"
unzip -oq "$ZIP"
cd "$HOME/MUNICTRIS"
git add .
if git diff --cached --quiet; then
  echo "Không có gì thay đổi so với lần trước."
  exit 0
fi
git commit -m "${1:-Cap nhat app}"
git push
echo "Xong! Render sẽ tự build lại trong 3-5 phút."
