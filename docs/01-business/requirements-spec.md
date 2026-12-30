# Đặc tả yêu cầu và truy vết

> Mục đích: Phân rã 10 nhóm Use Case thành 50 yêu cầu chức năng `FR-01..50` có mức ưu tiên MoSCoW, mô tả luồng quy trình 3 làn và bảng truy vết tới tiêu chí chấp nhận.
> Nguồn: Báo cáo phạm vi đề tài, `docs/01-business/use-cases.md`, `web/src/app/api/**`, `ai-service/services/**`.
> Rà soát lần cuối: 2026-12-29

## 1. Quy trình nghiệp vụ 3 làn

Luồng tuyển dụng đi qua ba làn gồm Ứng viên, Hệ thống Web & Dịch vụ AI, và Nhà tuyển dụng:
1. HR đăng ký xác thực Mã số thuế qua VietQR và đăng tin `active` có kỹ năng bắt buộc cùng hạn nộp (sinh `jd_hash`).
2. Ứng viên tìm tin đang mở, chọn CV đã lưu hoặc tải tệp `.pdf`/`.docx` mới để nộp đơn.
3. Máy chủ kiểm tra hạn nộp và điều kiện chống nộp trùng, lưu đơn `pending` kèm bản chụp `cv_snapshot` và thông báo cho HR, sau đó gọi dịch vụ AI chấm điểm độ phù hợp để lưu `ai_evaluations` (nếu AI lỗi thì lưu `pending_evaluation`).
4. HR xem danh sách xếp theo điểm `S` giảm dần, mở tệp CV PDF gốc, từ chối hàng loạt hồ sơ điểm thấp hoặc đặt lịch phỏng vấn xuất `.ics` và chuyển trạng thái tuyển dụng; ứng viên nhận thông báo và phản hồi lịch hẹn.

![Hình 3.1. Sơ đồ hoạt động quy trình tuyển dụng theo ba làn](../03-technical/diagrams/H3_1_quy_trinh_swimlane.png)

## 2. Thang ưu tiên MoSCoW

| Mức | Ý nghĩa | Ví dụ trong dự án |
|---|---|---|
| Must | Thiếu thì luồng tuyển dụng hoặc chấm điểm AI không vận hành được, hoặc sai lệch phân quyền | Đăng ký MST, đăng tin, đọc CV/OCR, nộp đơn + `cv_snapshot`, chấm điểm BGE-M3, ẩn điểm AI khỏi ứng viên |
| Should | Cần cho công việc sàng lọc hằng ngày của HR và khôi phục tài khoản | Khôi phục mật khẩu OTP, lọc ngày nộp, từ chối hàng loạt `dryRun`, chấm lại `/rescore-all`, đặt lịch phỏng vấn |
| Could | Tiện ích hỗ trợ trình diễn, tra cứu nhanh và xuất báo cáo | Trang `/tai-khoan-demo`, bảng lệnh `Ctrl/Cmd+K`, chế độ xem Kanban, so sánh 2 - 3 ứng viên, xuất `.csv` và `.ics` |

Won't (không làm): gọi API LLM trả phí, AI tự loại hồ sơ thay HR, trình tạo CV, phỏng vấn video, thanh toán, cổng `admin`.

## 3. Bảng yêu cầu chức năng và truy vết (`FR-01` đến `FR-50`)

| Mã | Yêu cầu chức năng | Vai trò | Ưu tiên | Use Case / AC | Tệp thực thi |
|---|---|---|---|---|---|
| FR-01 | Đăng ký tài khoản `candidate` bằng họ tên, email, mật khẩu `>= 6` ký tự | Khách | Must | UC-01 / AC-01.1 | `app/api/auth/register/route.ts` |
| FR-02 | Tra cứu thông tin doanh nghiệp theo MST 10/13 số qua VietQR (cache 7 ngày) | Khách | Must | UC-01 / AC-01.2 | `app/api/lookup/tax/[mst]/route.ts`, `tax-lookup.ts` |
| FR-03 | Bắt buộc MST đang hoạt động và không trùng khi đăng ký `hr`, tạo công ty `verified = true` | Khách | Must | UC-01 / AC-01.2, AC-01.3 | `app/api/auth/register/route.ts:52-118` |
| FR-04 | Đăng nhập theo email, mật khẩu `scrypt` và tab vai trò, cấp cookie `dv_token` | Khách | Must | UC-01 / AC-01.4 | `app/api/auth/login/route.ts` |
| FR-05 | Đăng xuất xóa cookie `dv_token` và đọc ngữ cảnh phiên hiện tại | UV, HR | Must | UC-01 / AC-01.4 | `app/api/auth/{logout,me}/route.ts` |
| FR-06 | Gửi mã OTP 6 số qua SMTP, lưu `otp_hash` hạn 10 phút, chờ gửi lại 60 giây | Khách | Should | UC-01 / AC-01.5 | `app/api/auth/forgot-password/route.ts` |
| FR-07 | Xác minh OTP tối đa 5 lần thử để cấp `reset_token` và đặt mật khẩu mới | Khách | Should | UC-01 / AC-01.5, AC-01.6 | `app/api/auth/{verify-reset-otp,reset-password}/route.ts` |
| FR-08 | Cập nhật họ tên, SĐT Việt Nam, ảnh đại diện hoặc mật khẩu mới | UV, HR | Should | UC-01 / AC-01.7 | `app/api/auth/me/route.ts` |
| FR-09 | Trang `/tai-khoan-demo` tìm kiếm và đăng nhập nhanh tài khoản mẫu trong DB | Khách | Could | UC-01 / AC-01.8 | `app/tai-khoan-demo/page.tsx` |
| FR-10 | Cập nhật hồ sơ công ty; khóa sửa tên và địa chỉ khi `verified = true` | HR | Must | UC-02 / AC-02.1 | `app/api/companies/route.ts` |
| FR-11 | Tải ảnh đại diện, logo, ảnh bìa `<= 10 MB`, kiểm tra magic bytes, nén WebP và xóa ảnh cũ | UV, HR | Should | UC-02 / AC-02.2 | `app/api/media/upload/route.ts`, `image-optimizer.ts` |
| FR-12 | Tạo tin tuyển dụng `draft` hoặc `active`, kiểm tra `parseJobInput`, sinh `slug` và `jd_hash` | HR | Must | UC-03 / AC-03.1 | `app/api/jobs/route.ts`, `lib/hr/job-input.ts` |
| FR-13 | Sửa tin thuộc công ty mình, tính lại `jd_hash` và báo số đơn bị lệch điểm AI | HR | Must | UC-03 / AC-03.2 | `app/api/jobs/[id]/route.ts` |
| FR-14 | Nhân bản tin thành bản nháp mới, tự cộng hạn nộp thêm 30 ngày nếu hạn cũ đã qua | HR | Should | UC-03 / AC-03.3 | `app/api/jobs/[id]/duplicate/route.ts` |
| FR-15 | Tự đóng tin `active` quá ngày `deadline` (`UTC+7`) và cho phép đóng/mở thủ công | HR / hệ thống | Must | UC-03 / AC-03.4 | `lib/db/store.ts:1084-1128`, `app/api/jobs/[id]/route.ts` |
| FR-16 | Xóa cứng tin chưa có đơn; chuyển sang `archived` nếu tin đã có đơn ứng tuyển | HR | Should | UC-03 / AC-03.5 | `app/api/jobs/[id]/route.ts` |
| FR-17 | Chấm lại tuần tự các đơn chưa rút bị thiếu điểm hoặc lệch `jd_hash` của tin | HR | Should | UC-03 / AC-03.6 | `app/api/jobs/[id]/rescore-all/route.ts` |
| FR-18 | Lấy danh sách 34 tỉnh/thành qua 3 nguồn dự phòng (cache 24 giờ) | Công khai | Should | UC-04 / AC-04.1 | `app/api/locations/provinces/route.ts`, `location-service.ts` |
| FR-19 | Tìm việc không phân biệt dấu, lọc tỉnh/ngành/hình thức/kinh nghiệm, sắp xếp mới nhất hoặc lương | Khách, UV | Must | UC-04 / AC-04.1 | `app/viec-lam/page.tsx`, `components/job/jobs-explorer.tsx` |
| FR-20 | Xem chi tiết tin (3 tin cùng ngành, tăng `view_count`) và trang công ty công khai | Khách, UV | Must | UC-04 / AC-04.2 | `app/viec-lam/[slug]/page.tsx`, `app/api/jobs/[id]/view/route.ts` |
| FR-21 | Sửa hồ sơ năng lực có cấu trúc (`candidate_profiles`) và ghi nguồn `field_sources` | UV | Should | UC-05 / AC-05.1 | `app/api/candidate-profile/route.ts` |
| FR-22 | Tải tệp CV `.pdf`/`.docx` `<= 5 MB` (multipart hoặc base64), đọc thử trước khi lưu `storage/cvs/` | UV | Must | UC-05 / AC-05.2, AC-05.3 | `app/api/cv-profiles/route.ts` |
| FR-23 | Đổi tên CV, đặt CV mặc định, bấm đọc lại (`reparse`), xóa hoặc ẩn mềm `archived = true` | UV | Should | UC-05 / AC-05.4 | `app/api/cv-profiles/[id]/route.ts`, `reparse/route.ts` |
| FR-24 | Kiểm tra quyền chủ sở hữu hoặc HR có đơn liên quan trước khi stream tệp CV gốc | UV, HR | Must | UC-05 / AC-05.5 | `app/api/files/cv/[id]/route.ts`, `hr-queries.ts:929-965` |
| FR-25 | Nộp đơn bằng CV đã lưu hoặc tệp CV mới kèm thư giới thiệu `<= 3.000` ký tự | UV | Must | UC-06 / AC-06.1 | `app/api/applications/route.ts` |
| FR-26 | Chặn nộp trùng đơn chưa rút vào cùng một tin ở cả API (`409`) và partial unique index | UV | Must | UC-06 / AC-06.2 | `app/api/applications/route.ts`, `mongo-client.ts:107-125` |
| FR-27 | Chụp `cv_snapshot` và ghi đơn `pending` + thông báo HR trước bước gọi AI | UV | Must | UC-06 / AC-06.1 | `app/api/applications/route.ts:165-215`, `hr-server.ts:159-171` |
| FR-28 | Giữ đơn đã lưu và ghi `pending_evaluation` khi cả hai kênh gọi AI đều lỗi | Hệ thống | Must | UC-06 / AC-06.3 | `app/api/applications/route.ts:232-257` |
| FR-29 | Hiển thị tiến trình 5 bước cho ứng viên và loại bỏ mọi trường điểm AI/ghi chú HR | UV | Must | UC-06 / AC-06.4 | `lib/hr/hr-queries.ts:518-541` |
| FR-30 | Cho phép ứng viên rút đơn ở 4 trạng thái đầu và tự hủy lịch phỏng vấn đang chờ | UV | Should | UC-06 / AC-06.5 | `app/api/applications/[id]/route.ts`, `hr-server.ts:93-158` |
| FR-31 | Tách dòng PDF có tọa độ qua PyMuPDF, dò khe trắng dọc và bỏ cột giả ngày tháng để đọc 1 - 2 cột | Nội bộ AI | Must | UC-07 / AC-07.1 | `ai-service/services/layout_engine.py:129-233` |
| FR-32 | Chuyển trang PDF thiếu chữ (`< 60` ký tự chữ-số hoặc lỗi `> 5%`) sang OpenCV + OCR `Tesseract`/`RapidOCR` | Nội bộ AI | Must | UC-07 / AC-07.2 | `ai-service/services/layout_engine.py:263-538` |
| FR-33 | Đọc đoạn văn, bảng và XML của `.docx`; dò kỹ năng cứng từ `skills_taxonomy.json` (182 kỹ năng) | Nội bộ AI | Must | UC-07 / AC-07.3 | `layout_engine.py:617-692`, `entity_extractor.py:39-54` |
| FR-34 | Đối sánh kỹ năng JD - CV qua 3 lớp (từ điển/đồng nghĩa, từ khóa lõi theo đoạn, vector BGE-M3) | Nội bộ AI | Must | UC-08 / AC-08.1 | `ai-service/services/fit_scorer.py:616-703` |
| FR-35 | Mã hóa CV & JD bằng `BAAI/bge-m3` (`2 x 1.024` tokens) + 18 đặc trưng qua `_BGEM3HybridHead`, hòa trộn `22%/78%` ra điểm `S` và nhận xét | Nội bộ AI | Must | UC-08 / AC-08.2 | `ai-service/services/fit_scorer.py:776-960` |
| FR-36 | Cung cấp dự phòng không gian con / luật từ vựng, cầu nối `cli.py` và API trạng thái mô hình | Nội bộ AI | Should | UC-08 / AC-08.3 | `fit_scorer.py:729-772,972-1060`, `cli.py`, `app/api/ai/status/route.ts` |
| FR-37 | Lọc phân trang ứng viên theo tin, nhãn AI, trạng thái, ngày nộp, chưa xem; sắp xếp 8 tiêu chí | HR | Must | UC-09 / AC-09.1 | `app/api/applications/route.ts`, `hr-queries.ts` |
| FR-38 | Hộp lệnh tìm nhanh `Ctrl/Cmd+K` trên cổng HR | HR | Could | UC-09 / AC-09.1 | `components/hr/hr-quick-search.tsx` |
| FR-39 | Ghi `viewed_by_hr_at` và thông báo `application_viewed` ngay lần đầu HR mở đơn | HR | Should | UC-09 / AC-09.2 | `lib/hr/hr-queries.ts:808-831` |
| FR-40 | Khung hồ sơ 360 độ 4 tab, xem CV PDF gốc, chấm lại 1 đơn (giữ 10 mục `history`) và so sánh 2 - 3 đơn | HR | Must | UC-09 / AC-09.2 | `applicant-detail.tsx`, `compare-dialog.tsx`, `POST /api/applications/[id]` |
| FR-41 | Đổi trạng thái theo `HR_TRANSITIONS` (bắt buộc lý do từ chối), chấm 1 - 5 sao, gắn thẻ, ghi chú, xem Kanban | HR | Must | UC-09 / AC-09.3 | `PATCH /api/applications/[id]`, `/api/applications/[id]/notes` |
| FR-42 | Xem trước (`dryRun`) và từ chối hàng loạt hồ sơ chưa phù hợp, bảo vệ đơn phỏng vấn/đề nghị, lọc email demo khi gửi SMTP | HR | Should | UC-09 / AC-09.4 | `app/api/applications/bulk/route.ts`, `mail-service.ts:40-62` |
| FR-43 | Xuất danh sách ứng viên theo bộ lọc ra tệp CSV 15 cột UTF-8 BOM | HR | Could | UC-09 / AC-09.5 | `app/api/applications/export/route.ts` |
| FR-44 | Đặt lịch phỏng vấn `15..480` phút, kiểm tra trùng giờ của HR (`409`), tự chuyển đơn sang `interviewing` | HR | Must | UC-10 / AC-10.1 | `app/api/interviews/route.ts`, `lib/hr/interviews.ts` |
| FR-45 | Dời/hủy/đánh dấu `no_show` và lưu phiếu đánh giá phỏng vấn 4 tiêu chí | HR | Should | UC-10 / AC-10.2 | `app/api/interviews/[id]/route.ts` |
| FR-46 | Ứng viên phản hồi lịch hẹn (*Xác nhận*, *Xin đổi lịch*, *Từ chối*) và báo cho HR | UV | Should | UC-10 / AC-10.3 | `app/api/interviews/[id]/route.ts` |
| FR-47 | Xuất tệp lịch `.ics` chuẩn `VCALENDAR 2.0` có nhắc hẹn trước 30 phút | UV, HR | Could | UC-10 / AC-10.3 | `app/api/interviews/[id]/ics/route.ts`, `interviews.ts:86-111` |
| FR-48 | Tạo thông báo theo 9 sự kiện, đồng bộ mỗi 30 giây và đánh dấu đã đọc | UV, HR | Should | UC-10 / AC-10.4 | `app/api/notifications/route.ts` |
| FR-49 | Thống kê KPI, phễu 5 bước, phân bố nhãn AI, biểu đồ ngày và tin sắp hết hạn (`7..90` ngày) | HR | Should | UC-10 / AC-10.5 | `app/api/hr/analytics/route.ts`, `hr-queries.ts:968-1236` |
| FR-50 | Tự tạo 28 chỉ mục MongoDB, seed dữ liệu mẫu và nâng lược đồ lên `schema_version = 3` | Hệ thống | Must | Hạ tầng | `lib/db/mongo-client.ts:87-162`, `store.ts:733-929` |
