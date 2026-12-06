# Hướng Dẫn Vận Hành 100% Miễn Phí Trên Cloud (GitHub Actions - \$0/tháng)

Hệ thống chạy hoàn toàn trên máy chủ GitHub Actions (`ubuntu-latest`), **không dùng CPU/GPU máy tính cá nhân của bạn**, tự động lên kịch bản, render video 1080×1920, tạo âm thanh ASMR và tự đăng lên 5 nền tảng theo lịch hàng ngày.

---

## 1. Đẩy code lên GitHub (1 lần duy nhất)

1. Tạo một repository **Private** hoặc **Public** trên GitHub (lưu ý: repo **Public** được miễn phí **không giới hạn** phút GitHub Actions; repo **Private** được miễn phí **2.000 phút/tháng**, đủ xuất ~30–60 video/ngày).
2. Không cần đẩy thư mục `Video mẫu/` lên GitHub nếu muốn repo nhẹ:
   ```bash
   git init
   git add package.json tsconfig.json vite.config.ts .gitignore .env.example config/ data/ src/ tests/ docs/ .github/
   git commit -m "init: MathPulse automated video pipeline"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO>.git
   git push -u origin main
   ```

---

## 2. Cấu hình Secrets miễn phí trên GitHub

Vào GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**, điền các secret cho những nền tảng bạn muốn tự đăng (nền tảng nào chưa điền hệ thống sẽ tự bỏ qua an toàn mà không làm lỗi các nền tảng còn lại):

### A. Tuỳ chọn AI & Kho lưu trữ tạm (đều miễn phí)
- `GEMINI_API_KEY` *(không bắt buộc)*: Hệ thống đã có bộ sinh hook & caption viral tích hợp sẵn tốn **\$0**. Nếu muốn AI viết lại hook đa dạng hơn, lấy key miễn phí tại Google AI Studio.
- **Cloudflare R2** *(miễn phí 10GB/tháng, cần để Instagram & Facebook kéo file MP4 từ URL công khai)*:
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` (bật Public Development URL hoặc gắn domain cho bucket R2).

### B. Kết nối 5 nền tảng mạng xã hội
1. **YouTube Shorts (dễ nhất, miễn phí, đăng công khai ngay):**
   - Tạo project trên Google Cloud Console → bật **YouTube Data API v3** → tạo OAuth 2.0 Client ID → lấy `Refresh Token` có scope `youtube.upload`.
   - Thêm: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`.
2. **Instagram Reels & Facebook Reels (Meta Graph API):**
   - Chuyển IG sang **Professional (Business/Creator)** và liên kết với **Facebook Page**.
   - Tạo App trên Meta for Developers → lấy Page/User Token có quyền `instagram_content_publish`, `pages_manage_posts`, `pages_read_engagement`.
   - Thêm: `META_ACCESS_TOKEN`, `IG_USER_ID`, `FB_PAGE_ID`.
3. **Pinterest Video Pin (Pinterest API v5):**
   - Dùng tài khoản Pinterest Business → tạo App trên Pinterest Developers → lấy token có scope `pins:write`, `boards:read`.
   - Thêm: `PINTEREST_ACCESS_TOKEN`, `PINTEREST_BOARD_ID`.
4. **TikTok (Content Posting API v2):**
   - Tạo App trên TikTok for Developers → bật **Content Posting API** → lấy `TIKTOK_ACCESS_TOKEN`.
   - Lưu ý: Khi app chưa qua TikTok Audit, đặt `TIKTOK_PRIVACY_LEVEL=SELF_ONLY` (đẩy vào riêng tư/bản nháp an toàn). Khi đã được duyệt đăng công khai, đổi thành `PUBLIC_TO_EVERYONE`.

---

## 3. Chạy thử & Theo dõi

- Vào tab **Actions** trên GitHub → chọn **Daily MathPulse Video Pipeline** → bấm **Run workflow** để chạy ngay 1 video kiểm tra.
- Mỗi ngày lúc **21:00 giờ Việt Nam (`14:00 UTC`)**, GitHub Actions sẽ tự động:
  1. Chọn hàm toán học tiếp theo chưa từng đăng trong `data/history.json`.
  2. Chạy Dry-Run kiểm tra vật lý & độ kịch tính.
  3. Render 3D `1080×1920` + âm thanh ASMR chuẩn `-14 LUFS`.
  4. Tự động đăng lên các nền tảng đã cấu hình và lưu log + video backup trong Artifacts 14 ngày.
