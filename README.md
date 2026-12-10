# MUNICTRIS — Next Generation Music Streaming Platform

> **Founder:** NM TRISTAN  
> **Slogan:** *Every Sound Has a Name.*  
> **Nhạc:** bảng xếp hạng, ảnh bìa và nghệ sĩ thật từ Deezer & Apple Music (bản nghe thử 30 giây trong app; nghe đầy đủ qua Deezer/Spotify). Vẫn hỗ trợ nguồn Creative Commons, upload nghệ sĩ và nhận diện âm thanh. Xem [docs/REAL_MUSIC.md](docs/REAL_MUSIC.md).

---

## Kiến trúc tổng thể

```text
MUNICTRIS/
├── frontend/             # React 18 + TypeScript + Tailwind CSS + Framer Motion + Vite
├── backend/              # Node.js + Express + TypeScript + Music Provider Adapters + DSP Identify
├── database/
│   ├── sqlite/           # SQLite DDL (mặc định, chạy ngay qua Node built-in node:sqlite)
│   └── postgres/         # PostgreSQL DDL sẵn sàng chuyển đổi qua DB_CLIENT=postgres
├── public/               # Favicon, Web App Manifest, 13 Mood Hub SVG artwork covers
├── assets/               # MUNICTRIS Logo & Wordmark SVG
├── docs/                 # Tài liệu kiến trúc & hướng dẫn triển khai Termux / GitHub
├── scripts/              # Dev runner & Secure ZIP packager
├── .env.example          # Biến môi trường mẫu (không chứa secret thật)
└── package.json          # Workspace scripts
```

## Tính năng hiện có

1. **Giao diện AMOLED cao cấp (`Black AMOLED`, `Electric Purple`, `Neon Pink`, `Cyan`, `White`)**:
   - Logo vector thiết kế riêng (`assets/munictris-logo.svg`, `assets/munictris-wordmark.svg`).
   - Bố cục responsive cho Desktop, Tablet và Mobile; thanh điều hướng cố định và Mini Player.
   - Đầy đủ 12 khu vực Trang chủ với carousel vuốt ngang mượt trên mobile.
2. **Music Catalog & Kiến trúc `MusicProviderAdapter`**:
   - Có 20 mục seed tham chiếu bản ghi Internet Archive; kiểm tra bàn giao truy cập được 20/20 metadata, license URL trùng và file audio tham chiếu tồn tại. Các mục không đại diện riêng cho nhạc Việt.
   - Adapter hỗ trợ **Local Artist/Admin Upload**, **Internet Archive (CC/PD)** tìm kiếm trực tiếp và import 1-click, và **Jamendo API v3** (cấu hình qua `JAMENDO_CLIENT_ID`).
   - Kiểm tra codec/bit-depth/sample-rate trực tiếp từ header tệp âm thanh — không bao giờ gắn nhãn Lossless/Hi-Res giả cho MP3.
3. **Music Player thực tế**:
   - Mini Player + Full Player với audio-reactive visualizer, tiến trình & tua nhạc, Shuffle, Repeat, Queue, Sleep Timer, Audio Quality switcher, Lyrics (khi được cấp phép), chia sẻ bài hát.
   - Chống phát chồng 2 bài, không dừng khi chuyển trang, lưu trạng thái vào `localStorage`.
4. **13 Mood Hubs & 7 Bảng xếp hạng thực tế**:
   - Đầy đủ 13 không gian: V-Pop Hot, US-UK Hits, Rap Việt, K-Pop, EDM, VinaHouse, Lofi Chill, Acoustic, Indie, Sad Music, Love Songs, Study Music, Night Drive.
   - Bảng xếp hạng chỉ tính lượt nghe hợp lệ (`>= 15 giây` hoặc `>= 30%` thời lượng), hiển thị nguồn và thời điểm cập nhật.
5. **MUNICTRIS IDENTIFY (Nhận diện âm thanh)**:
   - Có microphone, upload audio/video, fingerprint phổ và giai điệu, và đối chiếu với các track đã index trong Catalog.
   - Chỉ tra cứu catalog MUNICTRIS; chưa tích hợp AcoustID/AUDD để nhận diện toàn bộ nhạc ngoài catalog. Không bịa kết quả khi không khớp.
6. **Tài khoản, Thư viện & Nhạc Offline**:
   - Đăng ký, đăng nhập JWT + scrypt, thiết lập Admin Founder lần đầu an toàn (`POST /api/auth/bootstrap-admin`).
   - Favorites, Listening History, Recently Played, My Playlists (tạo/xóa/chia sẻ link), Followed Artists, Account Settings.
   - Trình quản lý Offline dùng Browser Cache API + IndexedDB, phát offline và chỉ tải bài được cấp phép (`allowDownload = true`). Tạm dừng được; tiếp tục hiện tải lại từ đầu, chưa nối phần tải dở bằng HTTP range.
7. **Admin Dashboard**:
   - Tải nhạc & ảnh bìa kèm cam kết bản quyền và phân tích header âm thanh tự động.
   - Quản lý Kho nhạc, Mood Hubs, Providers, Người dùng & phân quyền, Báo cáo bản quyền, Lỗi streaming và Nhật ký quản trị (`admin_audit_logs`).

## Trạng thái tích hợp và giới hạn cần biết

- **Nhạc thật (Deezer/Apple)**: chưa được chạy thử trực tiếp với mạng thật trong môi trường dựng gói này; logic đã kiểm tra bằng mạng giả lập. Lần đầu chạy hãy kiểm tra `npm run sync` in ra số bài > 0.
- **Giao diện mới**: chưa build/chạy thật trong môi trường dựng gói (không có `node_modules`). Nếu `npm run build --prefix frontend` báo lỗi TypeScript, gửi lại log để sửa.

- **Internet Archive**: Adapter bật mặc định, không cần API key. Khả dụng đã kiểm tra cho 20 mục seed tại thời điểm bàn giao; đây không phải cam kết uptime.
- **Artist/Admin uploads**: Hỗ trợ lưu trữ local và yêu cầu người tải lên xác nhận quyền sử dụng; cần vận hành quy trình xử lý báo cáo quyền sở hữu.
- **Jamendo**: Adapter đã có; cần `JAMENDO_CLIENT_ID` để gọi API. Không có credentials trong gói nên chưa kiểm tra phát nhạc Jamendo live.
- **Identify ngoài catalog**: Chưa tích hợp API AcoustID/AUDD. Các biến khóa trong `.env.example` chỉ là chỗ dự phòng và chưa kích hoạt tra cứu bên ngoài.
- **PostgreSQL**: Schema và adapter đã có; cần cài riêng gói `pg` trong backend và cấu hình database. SQLite là cấu hình mặc định đã được kiểm thử.
- **Redis và S3/R2**: Chỉ có biến cấu hình dự phòng; Redis cache và object-storage adapter chưa được triển khai. Upload hiện lưu cục bộ.
- **FFmpeg**: Có thể cài riêng để mở rộng giải mã và indexing; không đóng gói cùng dự án.
- **Kiểm thử thiết bị**: TypeScript/Vite production build đã qua; chưa chạy tương tác trên Android Browser, iPhone Safari, Edge hoặc tablet thật.

Xem [docs/DELIVERY_STATUS.md](docs/DELIVERY_STATUS.md) để biết phạm vi đã kiểm tra, các giới hạn và trạng thái nguồn nhạc.

---

## Hướng dẫn cài đặt & chạy dự án trên Máy tính (Linux / macOS / Windows)

Yêu cầu **Node.js >= 22.13.0** (tích hợp sẵn `node:sqlite`).

```bash
# 1. Giải nén và vào thư mục dự án
unzip MUNICTRIS_SOURCE_CODE.zip
cd MUNICTRIS

# 2. Tạo file .env từ mẫu
cp .env.example .env
# Mở .env và đổi JWT_SECRET thành chuỗi ngẫu nhiên dài tối thiểu 32 ký tự

# 3. Cài đặt dependencies
npm run install:all

# 4. Khởi tạo dữ liệu ban đầu (13 Mood Hubs + bộ CC mẫu)
npm run db:seed

# 4b. (Tuỳ chọn) lấy nhạc thật ngay, cần internet. Nếu bỏ qua, server tự làm khi chạy.
npm run sync
# 4c. (Tuỳ chọn) tải ảnh người thật cho banner/poster
npm run promo:photos

# 5. Chạy môi trường Development (Frontend :5173 + Backend :4000)
npm run dev

# Hoặc chạy riêng từng dịch vụ:
npm run dev:backend   # API Express tại http://localhost:4000
npm run dev:frontend  # Vite React tại http://localhost:5173
```

### Chạy bản Production:

```bash
npm run build
NODE_ENV=production npm start
# Truy cập http://localhost:4000
```

### Chạy kiểm thử tự động:

```bash
npm test
```

> **Lưu ý tài khoản Admin lần đầu:** Hệ thống không lưu mật khẩu Admin cứng trong mã nguồn. Khi mở website lần đầu, nhấn **Đăng nhập → Setup Admin** để tạo tài khoản Founder/Admin bảo mật của bạn (hoặc điền `ADMIN_BOOTSTRAP_EMAIL` và `ADMIN_BOOTSTRAP_PASSWORD` vào `.env` trước khi chạy `npm run db:seed`).

---

Xem thêm hướng dẫn chạy và đẩy GitHub bằng Termux tại [docs/TERMUX_DEPLOY.md](docs/TERMUX_DEPLOY.md).
