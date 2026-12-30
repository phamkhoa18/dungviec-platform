# Tính năng đã cài đặt

> Mục đích: Kiểm kê các tính năng đang hoạt động trong `web/` và `ai-service/` kèm đường dẫn mã nguồn và trạng thái thực tế.
> Nguồn: `web/src/app/**`, `web/src/components/**`, `web/src/lib/**`, `ai-service/**`.
> Rà soát lần cuối: 2026-12-29

Chú thích trạng thái: `complete` (đã nối thông giao diện - API - CSDL) ; `partial` (đã có API hoặc mô-đun nhưng chưa nối giao diện, hoặc chỉ dùng một phần) ; `stubbed` (khai báo kiểu dự phòng, chưa có luồng chạy).

## 1. Khu vực Công khai và Xác thực (`web/src/`)

| Tính năng | Đường dẫn mã nguồn | Trạng thái | Ghi chú |
|---|---|---|---|
| Trang chủ tìm việc nhanh | `app/page.tsx`, `components/home/home-client.tsx` | complete | SSR 6 tin mới nhất từ `listPublicJobs()`, ô từ khóa + `LocationPicker`, lưới nhóm nghề phổ biến. |
| Tìm kiếm & lọc việc làm | `app/viec-lam/page.tsx`, `components/job/jobs-explorer.tsx` | complete | Lọc từ khóa bỏ dấu, 34 tỉnh/thành (`Toàn quốc`, `Remote`), 14 nhóm ngành, 5 hình thức, 3 mức kinh nghiệm; sắp xếp mới nhất / lương cao nhất; 12 tin/trang; `Sheet` lọc trên mobile. |
| Chi tiết tin & đếm lượt xem | `app/viec-lam/[slug]/page.tsx`, `components/job/job-view-tracker.tsx` | complete | Hiện yêu cầu, kỹ năng, hạn nộp, 3 tin cùng ngành, khóa nút nộp khi hết hạn; gọi `POST /api/jobs/[id]/view` cho tin `active`. |
| Trang công ty công khai | `app/cong-ty/[slug]/page.tsx` | complete | Ảnh bìa, logo, huy hiệu `Doanh nghiệp xác thực`, phúc lợi, danh sách tin đang mở của công ty. |
| Đăng ký (Ứng viên & HR tra MST) | `app/dang-ky/page.tsx`, `components/auth/auth-form.tsx` | complete | Ứng viên 1 bước; HR 2 bước gọi `GET /api/lookup/tax/[mst]` điền chỉ đọc tên và địa chỉ từ VietQR, chặn MST ngừng hoạt động hoặc trùng (`409`). |
| Đăng nhập / đăng xuất | `app/dang-nhap/page.tsx`, `app/api/auth/{login,logout}/route.ts` | complete | Cookie `dv_token` HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`, `Secure` ở prod), chặn đăng nhập chéo tab vai trò (`403`). |
| Quên mật khẩu qua OTP email | `app/quen-mat-khau/page.tsx`, `components/auth/forgot-password-form.tsx` | complete | 3 bước: gửi OTP 6 số qua SMTP (hạn 10 phút, chờ 60s) -> xác minh OTP (tối đa 5 lần) -> đặt mật khẩu mới. |
| Danh bạ tài khoản demo | `app/tai-khoan-demo/page.tsx`, `components/auth/demo-accounts-client.tsx` | complete | Trang công khai phục vụ hội đồng chấm: đọc 17 HR + 202 ứng viên từ DB, tìm kiếm, phân trang 20, đăng nhập 1 chạm (`123456`). |

## 2. Khu vực Ứng viên (`web/src/app/ung-vien/`)

| Tính năng | Đường dẫn mã nguồn | Trạng thái | Ghi chú |
|---|---|---|---|
| Tab Hồ sơ năng lực (`?tab=info`) | `components/candidate/profile/candidate-profile-tab.tsx`, `app/api/candidate-profile/route.ts` | complete | Sửa trực tiếp thông tin cơ bản, tóm tắt, kỹ năng cứng/mềm, kinh nghiệm, học vấn, chứng chỉ, dự án, ngoại ngữ; thanh % hoàn thiện. Các trường `expected_salary`, `open_to_work` không có trên giao diện. |
| Tab Quản lý CV (`?tab=cv`) | `components/candidate/candidate-account-client.tsx`, `app/api/cv-profiles/**` | complete | Tải `.pdf`/`.docx` `<= 5 MB`, đổi tên, đặt CV chính, đọc lại (`reparse`), xóa/ẩn mềm, xem trước 2 tab (PDF gốc / `raw_text`), cảnh báo `Chưa đọc rõ chữ`. |
| Hộp thoại nộp đơn | `components/job/apply-dialog.tsx`, `app/api/applications/route.ts` | complete | Chọn CV đã lưu hoặc tải CV mới kèm thư giới thiệu `<= 3.000` ký tự; chụp `cv_snapshot`, chặn nộp trùng (`409`), gọi chấm điểm AI. |
| Tab Đơn ứng tuyển (`?tab=applications`) | `candidate-account-client.tsx`, `app/ung-vien/don-ung-tuyen/page.tsx` | complete | Thanh tiến trình 5 bước, huy hiệu `Nhà tuyển dụng đã xem`, rút đơn, phản hồi lịch phỏng vấn, tải `.ics`. Tuyến `/ung-vien/don-ung-tuyen` redirect về `?tab=applications`. |
| Tab Cài đặt tài khoản (`?tab=profile`) | `candidate-account-client.tsx`, `app/api/auth/me/route.ts` | complete | Sửa họ tên, SĐT, tải/xóa avatar WebP, đổi mật khẩu mới (chưa yêu cầu mật khẩu cũ). |

## 3. Khu vực Nhà tuyển dụng (`web/src/app/nha-tuyen-dung/`)

| Tính năng | Đường dẫn mã nguồn | Trạng thái | Ghi chú |
|---|---|---|---|
| Tổng quan thống kê | `app/nha-tuyen-dung/tong-quan/tong-quan-view.tsx`, `app/api/hr/analytics/route.ts` | complete | Chu kỳ `7/14/30/90` ngày, cảnh báo tin hết hạn `<= 7` ngày, 4 cụm KPI, phễu 5 bước, phân bố 3 nhãn AI, biểu đồ ngày, top 10 tin, 6 lịch PV tới, 10 hoạt động gần nhất. |
| Quản lý vòng đời tin tuyển dụng | `app/nha-tuyen-dung/tin-tuyen-dung/tin-tuyen-dung-view.tsx`, `components/hr/job-form-dialog.tsx` | complete | Biểu mẫu 4 phần (3 chế độ lương, cảnh báo chưa lưu), 5 tab trạng thái, nhân bản nháp, đóng/mở lại, xóa/lưu trữ, nút `Chấm lại N CV` khi lệch `jd_hash`. |
| Bảng xếp hạng & lọc ứng viên | `app/nha-tuyen-dung/ung-vien/ung-vien-view.tsx`, `lib/hr/hr-queries.ts` | complete | 8 kiểu sắp xếp (mặc định điểm AI giảm dần), lọc tin/nhãn AI/trạng thái/chưa xem/khoảng ngày nộp, đồng bộ URL, xóa lọc giữ lại tin đang chọn. |
| Khung chi tiết 360 độ & xem CV | `components/hr/applicant-detail.tsx`, `components/hr/cv-preview-dialog.tsx` | complete | Khung cạnh 4 tab (*Đánh giá AI*, *Hồ sơ CV*, *Phỏng vấn*, *Ghi chú & Lịch sử*), chấm 1 - 5 sao, gắn thẻ, đổi trạng thái, chấm lại đơn lẻ, mở PDF gốc/văn bản. |
| So sánh ứng viên & Kanban | `components/hr/compare-dialog.tsx`, `ung-vien-view.tsx` (`?view=kanban`) | complete | Chọn 2 - 3 dòng để so sánh điểm, xác suất, kỹ năng khớp/thiếu. Kanban 6 cột (15 thẻ/cột) ở chế độ chỉ xem, bấm thẻ mở khung 360 độ. |
| Từ chối hàng loạt & xuất CSV | `components/hr/bulk-reject-dialog.tsx`, `app/api/applications/{bulk,export}/route.ts` | complete | Chế độ `ids` (`<= 500` đơn) và `unsuitable` (xem trước `dryRun`, bảo vệ đơn phỏng vấn/đề nghị, gửi email SMTP theo lô 4 thư bỏ qua email demo); xuất CSV 15 cột UTF-8 BOM. |
| Quản lý phỏng vấn & phiếu chấm | `app/nha-tuyen-dung/lich-phong-van/lich-phong-van-view.tsx`, `components/hr/interview-dialog.tsx` | complete | 6 tab lọc, kiểm tra trùng giờ của HR (`409` + ghi đè `force`), tải `.ics`, đánh dấu `no_show`, phiếu chấm 4 tiêu chí (*Đạt / Cân nhắc / Không đạt*). |
| Hồ sơ công ty & tìm nhanh `Ctrl+K` | `app/nha-tuyen-dung/cong-ty/cong-ty-view.tsx`, `components/hr/hr-quick-search.tsx` | complete | Khóa thông tin pháp lý MST, tải logo/ảnh bìa/avatar WebP; hộp lệnh `Ctrl/Cmd+K` tìm ứng viên và tin từ mọi màn hình HR. |
| Chẩn đoán AI & thông báo | `components/shared/notification-bell.tsx`, `app/api/ai/status/route.ts` | partial | Chuông thông báo đồng bộ mỗi 30s hoạt động đầy đủ; `GET /api/ai/status` đã có ở backend (yêu cầu role `hr`) nhưng chưa gắn màn hình gọi trên UI. |
| Phân hệ `admin` | `lib/db/types.ts:7`, `app/api/auth/login/route.ts:34` | stubbed | Chỉ có giá trị trong union `UserRole`, không có trang hay API riêng. |

## 4. Dịch vụ AI (`ai-service/`)

| Tính năng | Đường dẫn mã nguồn | Trạng thái | Ghi chú |
|---|---|---|---|
| Đọc PDF 1 - 2 cột, OCR & DOCX | `services/cv_parser.py`, `services/layout_engine.py`, `services/entity_extractor.py` | complete | PyMuPDF + tách cột `_find_column_split`, OpenCV + `Tesseract`/`RapidOCR` theo từng trang, đọc `.docx` + XML fallback, dò 182 kỹ năng cứng. |
| Tách mục chi tiết `structure_cv` | `services/cv_structurer.py:1548-1665`, `data/vn_locations.json` | partial | Mã tách mục học vấn/kinh nghiệm có trong tệp nhưng luồng `parse-cv` chỉ gọi `SkillTaxonomy` và hàm tính tháng kinh nghiệm; `parsed_data` để `null`. |
| Chấm điểm `BAAI/bge-m3` Hybrid | `services/fit_scorer.py`, `models/best_cvjd_model/bge_m3_hybrid_head.pt` | complete | Đối sánh kỹ năng 3 lớp, vector `2.048`-d + 18 đặc trưng qua `_BGEM3HybridHead`, hòa trộn `22%/78%`, dự phòng subspace / luật từ vựng. |
| Chấm điểm lô `/evaluate-fit-batch` | `ai-service/main.py:122-145,215-222` | partial | Endpoint Python hoạt động (`<= 50` mục/lô), nhưng `POST /api/jobs/[id]/rescore-all` phía web đang gọi tuần tự `/evaluate-fit` cho từng đơn. |
