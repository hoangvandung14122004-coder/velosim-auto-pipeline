# Kết Nối Tự Động Đăng Kênh `VeloSim` (Không Cần Can Thiệp Thủ Công)

Tài liệu này hướng dẫn bạn kết nối hệ thống với **5 kênh VeloSim** và đẩy lên **GitHub Actions (\$0/tháng)** để sau khi AI tạo xong video, hệ thống tự đăng thẳng lên các nền tảng mỗi ngày.

---

## Bước 1 — Đẩy Code `VeloSim` Lên GitHub (3 phút)

1. Tạo một repository mới trên GitHub (ví dụ `velosim-auto-pipeline`).
2. Mở Terminal tại `/Applications/Dung/VND` và đẩy code lên (không đẩy thư mục `Video mẫu/` và `.env` để nhẹ và bảo mật):
   ```bash
   git init
   git add package.json package-lock.json tsconfig.json vitest.config.ts vite.config.ts .gitignore .env.example config/ data/ src/ tests/ docs/ .github/
   git commit -m "init: VeloSim automated video pipeline"
   git branch -M main
   git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/velosim-auto-pipeline.git
   git push -u origin main
   ```

---

## Bước 2 — Kết Nối YouTube Shorts Trước (5 phút, chạy công khai ngay)

1. Vào [Google Cloud Console](https://console.cloud.google.com/) → tạo Project mới (`VeloSim`) → **APIs & Services → Library** → bật **YouTube Data API v3**.
2. Vào **APIs & Services → OAuth consent screen**: chọn **External** → thêm email Google quản lý kênh `VeloSim` vào mục **Test users**.
3. Vào **Credentials → Create Credentials → OAuth client ID** → chọn **Web application**, thêm **Authorized redirect URI**:
   ```text
   http://127.0.0.1:3456/callback
   ```
4. Tạo file `.env` từ `.env.example` tại `/Applications/Dung/VND/.env`, điền `YOUTUBE_CLIENT_ID` và `YOUTUBE_CLIENT_SECRET`, rồi chạy lệnh trợ lý:
   ```bash
   npm run auth:youtube
   ```
   Bấm link hiện trên màn hình, đăng nhập đúng kênh **VeloSim** → hệ thống tự lưu `YOUTUBE_REFRESH_TOKEN` vào `.env`.
5. Mở GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**, thêm 3 secret:
   - `YOUTUBE_CLIENT_ID`
   - `YOUTUBE_CLIENT_SECRET`
   - `YOUTUBE_REFRESH_TOKEN`
6. Vào tab **Actions → Daily VeloSim Video Pipeline → Run workflow** để kiểm chứng video đầu tiên của `VeloSim` tự render trên Cloud và tự đăng lên YouTube Shorts!

---

## Bước 3 — Kết Nối 4 Nền Tảng Còn Lại (Cloudflare R2 + Meta + Pinterest + TikTok)

### A. Tạo Cloudflare R2 miễn phí (10GB/tháng — cần để Instagram & Facebook kéo file MP4)
1. Đăng nhập Cloudflare → **R2 Object Storage → Create bucket** (ví dụ `velosim-videos`).
2. Trong tab **Settings** của bucket, bật **Public Development URL** (dạng `https://pub-xxxx.r2.dev`).
3. Tạo **R2 API Token** (quyền *Object Read & Write*).
4. Thêm 5 secret vào GitHub: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`.

### B. Instagram Reels & Facebook Reels (Meta Graph API)
- Đảm bảo tài khoản **Instagram (@velosim)** đang là **Professional** và đã liên kết với **Facebook Page (VeloSim)**.
- Tạo App trên Meta for Developers → lấy token có quyền `instagram_content_publish`, `pages_manage_posts`, `pages_read_engagement`.
- Thêm 3 secret vào GitHub: `META_ACCESS_TOKEN`, `IG_USER_ID`, `FB_PAGE_ID`.

### C. Pinterest Video Pin (Pinterest API v5)
- Trên tài khoản **Pinterest Business** → tạo App trên Pinterest Developers → lấy Access Token (`pins:write`, `boards:read`) và Board ID.
- Thêm 2 secret vào GitHub: `PINTEREST_ACCESS_TOKEN`, `PINTEREST_BOARD_ID`.

### D. TikTok (Content Posting API v2)
- Tạo App trên TikTok for Developers → bật **Content Posting API** → lấy `TIKTOK_ACCESS_TOKEN`.
- Thêm vào GitHub: `TIKTOK_ACCESS_TOKEN` và `TIKTOK_PRIVACY_LEVEL` (`SELF_ONLY` khi app chưa audit xong, hoặc `PUBLIC_TO_EVERYONE` sau khi đã được duyệt đăng công khai).

---

## Bước 4 — Kiểm Tra Trạng Thái Kết Nối Trước Khi Chạy

Chạy lệnh sau tại `/Applications/Dung/VND` để kiểm tra xem nền tảng nào đã sẵn sàng và xác thực token trực tiếp:

```bash
npm run check:publish -- --verify
```

> Mỗi nền tảng đã đủ secret sẽ tự động đăng; nền tảng nào chưa điền secret sẽ tự động bỏ qua an toàn mà không làm gián đoạn các nền tảng còn lại.
