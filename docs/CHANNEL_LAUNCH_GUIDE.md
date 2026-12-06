# Hướng Dẫn Tạo 5 Kênh Từ Đầu & Tối Ưu Thuật Toán Đề Xuất (Global)

Vì bạn chưa tạo các kênh, phần dưới đây hướng dẫn từng bước lập đúng loại tài khoản trên **YouTube, TikTok, Instagram, Facebook, Pinterest**, tối ưu SEO hồ sơ ngay từ ngày đầu để video mới đăng **dễ cắn đề xuất Global** (Mỹ, Anh, Canada, Úc, châu Âu) và không bị kẹt 0 view.

---

## 1. Đồng Bộ Tên Thương Hiệu & Handle Trước Khi Tạo Kênh

- Nên dùng **1 tên duy nhất** trên cả 5 nền tảng để người xem dễ tìm kiếm và tạo uy tín thương hiệu:
  - Ví dụ mặc định hiện tại trong [brand.json](file:///Applications/Dung/VND/config/brand.json): **`MathPulse`** / **`@mathpulse.sim`** (bạn có thể đổi sang tên bạn thích, rồi sửa lại `channelName`, `handle`, `seriesTag` trong `config/brand.json`).
- **Ảnh đại diện (Avatar):** Nên là biểu tượng tối giản nền tối (hình quả cầu phát sáng hoặc ký hiệu toán học 3D) khớp phong cách video.
- **Bio chuẩn SEO tiếng Anh (dùng chung cho 5 kênh):**
  > `3D Math & Physics Simulations ⚡ Who wins? Satisfying ASMR math battles daily.`

---

## 2. Tạo Đúng Loại Tài Khoản Trên Từng Nền Tảng

| Nền tảng | Loại tài khoản bắt buộc | Thiết lập SEO quan trọng ngay khi tạo |
| :--- | :--- | :--- |
| **1. YouTube** | Kênh YouTube thường → **Xác minh số điện thoại** (Advanced Features) | Trong YouTube Studio → *Settings → Channel → Basic info*: chọn **Country of residence = United States** (hoặc Global), nhập **Channel Keywords**: `math simulation, 3d math race, physics simulation, oddly satisfying, exponential growth, asmr physics, stem shorts`. |
| **2. TikTok** | Tài khoản cá nhân chuyển sang **Creator** (hoặc **Business** để nối API sau) | Tương tác nhẹ 2–3 ngày trên feed tiếng Anh (like/follow các kênh `@ray.math2026`, `@physics.pop`...) trước khi đăng hàng loạt để thuật toán nhận diện tệp người xem STEM Global. |
| **3. Instagram** | Chuyển từ Personal sang **Professional → Creator / Business** | **Bắt buộc** liên kết với Facebook Page trong phần *Account Center* thì Meta API mới cho phép tự động đăng Reels. |
| **4. Facebook** | Tạo **Facebook Page** riêng (không đăng bằng trang cá nhân) | Chọn hạng mục Page là **Science, Technology & Engineering** hoặc **Digital Creator**. Liên kết trực tiếp với Instagram Professional ở trên. |
| **5. Pinterest** | Chuyển/tạo **Pinterest Business Account** (miễn phí) | Tạo sẵn 2–3 Board có tên chứa từ khoá tìm kiếm: `3D Math Simulations`, `Oddly Satisfying Physics`, `Visual Math & STEM`. |

---

## 3. Vì Sao Bộ SEO Mới Giúp Video Dễ Được Đề Xuất?

Mỗi lần hệ thống chạy `plan` hoặc `run-one`, file `output/<jobId>/seo_pack.md` được tạo tự động với cấu trúc tối ưu riêng cho thuật toán từng nền tảng:

1. **YouTube Shorts:**
   - Tiêu đề ngắn gọn (`<= 70 ký tự`, không bị cắt trên điện thoại), đặt từ khoá chính ở đầu (`3^n vs n! — Who Wins? #shorts #math`).
   - Có đủ **13 Search Tags** (`math simulation`, `3d math race`, `exponential growth`...) + mô tả tự động chỉ ra **điểm đảo chiều toán học** (ví dụ Level 7) + câu hỏi kích bình luận (`Pinned Comment`).
2. **TikTok:**
   - Dòng mở đầu tối ưu cho **TikTok Search** (`<= 100 ký tự`), kích thích người xem trả lời phe thắng trước khi xem đến cuối + **5 hashtag cân bằng** (tránh nhồi 15–20 hashtag dễ bị bóp reach).
3. **Instagram Reels:**
   - Hook gây tò mò ngay trước nút `...more`, có **Save & Share CTA** (2 tín hiệu thuật toán IG đánh giá cao nhất) + **6 hashtag chuẩn ngách**.
4. **Facebook Reels:**
   - Câu mở đầu đánh vào tâm lý chọn phe (*"Most people pick wrong before Level 7!"*) giúp tăng lượt bình luận tranh luận.
5. **Pinterest Video Pin:**
   - Tiêu đề và mô tả dài tự nhiên giàu từ khoá tìm kiếm thị giác + **Alt Text** chi tiết (Pinterest ưu tiên văn bản tự nhiên & Alt Text, **không dùng spam hashtag**).

---

## 4. Lịch & Tần Suất Đăng Cho Kênh Mới (Tránh Kẹt 0 View)

- **Khung giờ vàng tệp Global (US/EU):** `14:00 – 17:00 UTC` (tức **`21:00 – 00:00` giờ Việt Nam**). Đây cũng là lý do workflow [daily-video.yml](file:///Applications/Dung/VND/.github/workflows/daily-video.yml) đang đặt lịch tự chạy lúc `14:00 UTC`.
- **Tần suất an toàn cho kênh mới:**
  - **Tuần 1:** Đăng **1 video / ngày** (đều đặn cùng khung giờ, giữ chất lượng đồng nhất).
  - **Tuần 2 trở đi:** Khi video đã có đề xuất ổn định (vài trăm đến vài nghìn view), tăng lên **2 video / ngày** (cách nhau ít nhất 4–6 tiếng).
  - **Không** xả 5–10 video liên tiếp trong ngày đầu tiên lập kênh mới (dễ bị bộ lọc spam đánh dấu).

---

## 5. Thứ Tự Kết Nối Tự Động Đăng (Từ Dễ Đến Khó)

1. **Giai đoạn vừa tạo kênh (Ngày 1–3):**
   - Bạn có thể tải `final.mp4` + copy sẵn tiêu đề/mô tả từ `seo_pack.md` đăng tay 1–2 video đầu để khởi động kênh cực nhanh, **hoặc** kết nối **YouTube Shorts API** trước (chỉ mất ~10 phút tạo OAuth trên Google Cloud Console, miễn phí và đăng công khai được ngay).
2. **Tuần 1:**
   - Bật **Cloudflare R2** (miễn phí 10GB/tháng) + kết nối **Pinterest API v5** và **Meta Graph API** (tự đăng đồng thời cả **Instagram Reels** + **Facebook Reels**).
3. **Tuần 2:**
   - Nộp duyệt **TikTok Content Posting API** (trước khi duyệt xong, `TIKTOK_PRIVACY_LEVEL=SELF_ONLY` sẽ tự đẩy video vào hộp nháp/riêng tư để bạn bấm nút đăng trong 3 giây trên điện thoại; sau khi duyệt đổi sang `PUBLIC_TO_EVERYONE` để tự đăng công khai 100%).
