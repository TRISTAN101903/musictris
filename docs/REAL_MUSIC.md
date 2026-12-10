# Nhạc thật, ảnh thật và giao diện mới

## Nhạc lấy từ đâu

| Nguồn | Cần key? | Dùng để |
|---|---|---|
| **Deezer** (API công khai) | Không | Bảng xếp hạng, tìm kiếm, ảnh bìa, ảnh nghệ sĩ, **bản nghe thử 30 giây** |
| **Apple Music** (RSS chart + iTunes lookup) | Không | Bảng xếp hạng Việt Nam, dự phòng khi Deezer lỗi |
| **Spotify** (tuỳ chọn) | Có (`SPOTIFY_CLIENT_ID/SECRET`) | Chỉ gắn link/embed "nghe đầy đủ trên Spotify" |

Giới hạn cần biết, nói thẳng:

- **Spotify không cho phát nhạc của họ trong app khác**, nên app không phát tiếng từ Spotify. Mỗi bài có nút mở/tìm trên Spotify.
- Bản phát trong app là **preview 30 giây** do Deezer/Apple công khai cho mục đích nghe thử. Nghe đủ bài thì mở app gốc.
- Dùng cho thương mại (quảng cáo, thu phí) cần thỏa thuận cấp phép riêng với Deezer/Apple/hãng đĩa.
- Chỉ lưu **đường dẫn** ảnh bìa, không lưu file ảnh. Link preview của Deezer hết hạn nên app lấy link mới mỗi lần phát.

## Cách chạy (Termux hoặc máy tính)

```bash
cp .env.example .env     # đổi JWT_SECRET
npm run install:all
npm run dev              # mở server; tự lấy nhạc thật ở nền (lần đầu khoảng 30–60 giây, cần mạng)
```

Mở `http://localhost:5173`. Trang chủ hiện thanh "Đang lấy nhạc thật..." rồi tự tải lại.

Lấy tay / làm mới:

```bash
npm run sync             # chạy đồng bộ và in thống kê
```

Admin cũng có `POST /api/admin/catalog/sync` (trạng thái: `GET /api/admin/catalog/sync`).

Tuỳ chỉnh trong `.env`: `REAL_CATALOG_ENABLED`, `REAL_CATALOG_AUTO_SYNC`, `REAL_CATALOG_COUNTRY`, `REAL_CATALOG_REFRESH_HOURS`, `KEEP_CC_SEED`.

Không có mạng thì dữ liệu cũ giữ nguyên, không bị xoá. 20 bài Creative Commons mẫu cũ chỉ bị **ẩn** sau khi đồng bộ thành công (đặt `KEEP_CC_SEED=true` để giữ).

Tìm kiếm cũng lấy thẳng từ Deezer: gõ tên bài/nghệ sĩ, kết quả được nhập vào catalog để phát, yêu thích, thêm playlist. Mở trang nghệ sĩ/album sẽ nạp thêm bài của họ.

## Ảnh giới thiệu và poster

Tôi không tạo/tải ảnh người thật được trong môi trường làm việc, nên có 3 công cụ để bạn làm trên máy mình:

1. `npm run promo:photos` — tải ảnh **người thật đang nghe nhạc** (giấy phép CC0/CC BY từ Openverse) vào `public/promo/`. `hero.jpg` tự hiện ở banner trang chủ, kèm ghi công. Muốn ảnh riêng: chép đè file của bạn lên `hero.jpg`.
2. `public/promo/poster.html` — poster 4:5 (1080×1350), dùng `poster-1.jpg`. Mở bằng trình duyệt (`/promo/poster.html?full=1` để đúng kích thước) rồi chụp màn hình/in PDF.
3. `docs/POSTER_PROMPTS.md` — prompt để tạo ảnh AI chân thực, nếu bạn muốn ảnh riêng.

Ảnh có người: nếu dùng quảng cáo thương mại, tự kiểm tra lại giấy phép và quyền hình ảnh.

## Giao diện

Nền đen ấm phẳng, một màu nhấn, font Be Vietnam Pro, không glow/gradient neon. Ảnh bìa là trọng tâm. Điện thoại có thanh điều hướng dưới (chừa vùng an toàn), máy tính có thanh bên. Mọi ảnh bị lỗi sẽ rơi về ảnh nền trung tính.
Muốn đổi màu: sửa `frontend/tailwind.config.js` (mục `colors`).

## Sửa trực tiếp trên Termux

```bash
pkg install nano
nano frontend/src/pages/HomePage.tsx   # Vite tự tải lại khi lưu
```

## Mở rộng kho nhạc (nạp thêm)

Sau lần đồng bộ chính, app tự nạp thêm nền: bảng xếp hạng 7 thể loại (pop, rap, rock, dance, alternative, electro, châu Á) và ~25 bài nổi bật của ~110 nghệ sĩ Việt + quốc tế.
Danh sách nghệ sĩ nằm trong `backend/src/realCatalog/expand.ts` (mảng `VN_ARTISTS`, `WORLD_ARTISTS`) — sửa bằng `nano` rồi chạy lại. Tắt bằng `REAL_CATALOG_EXPAND=false`.
Chạy tay: `npm run sync` (xong sẽ nạp thêm luôn). Tìm kiếm trong app cũng tự nạp bất kỳ bài nào bạn gõ.

Ghi chú về `zmb3/spotify`: đó là thư viện Go, không dùng trực tiếp được trong app Node này. Phần gọi API Spotify tương đương đã có sẵn ở `spotify.ts` (tùy chọn, chỉ lấy thông tin/liên kết, không phát nhạc).
