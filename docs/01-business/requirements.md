# Yêu cầu hệ thống

> Mục đích: Liệt kê những gì từng nhóm người dùng hiện làm được trên hệ thống và 15 yêu cầu phi chức năng định lượng đọc từ mã nguồn.
> Nguồn: `docs/03-technical/api-spec.md`, `docs/01-business/roles-permissions.md`, `docs/01-business/business-rules.md`, `web/src/app/api/**`, `ai-service/**`.
> Rà soát lần cuối: 2026-12-29

Danh sách dưới đây phản ánh hành vi đang chạy trong mã nguồn. Các phần chủ đích không làm được ghi dưới mục "Không hỗ trợ" của từng vai trò.

## 1. Chức năng phía Khách và Ứng viên (`candidate`)

| Nhóm | Khả năng hiện có | Điểm cuối / tệp xử lý |
|---|---|---|
| Tài khoản | Đăng ký, đăng nhập theo tab vai trò, đăng xuất, quên/đặt lại mật khẩu qua OTP 6 số, sửa họ tên/SĐT/ảnh đại diện/mật khẩu mới | `/api/auth/{register,login,logout,me,forgot-password,verify-reset-otp,reset-password}` |
| Tìm việc | Tìm theo từ khóa bỏ dấu, lọc theo 34 tỉnh/thành (`Toàn quốc`, `Remote`), 14 nhóm ngành, 5 hình thức làm việc, 3 mức kinh nghiệm; sắp xếp mới nhất hoặc lương cao nhất | `web/src/lib/jobs/public-jobs.ts`, `components/job/jobs-explorer.tsx`, `GET /api/jobs` |
| Xem chi tiết | Mở chi tiết tin `/viec-lam/[slug]` (gợi ý 3 tin cùng ngành, tăng `view_count`) và trang công ty `/cong-ty/[slug]` | `POST /api/jobs/[id]/view`, `app/cong-ty/[slug]/page.tsx` |
| Hồ sơ năng lực | Sửa học vấn, kinh nghiệm, kỹ năng cứng/mềm, dự án, chứng chỉ, ngoại ngữ, liên kết cá nhân; tính phần trăm điền hồ sơ | `GET, PUT /api/candidate-profile` (`lib/profile/profile-server.ts`) |
| Quản lý CV | Tải tệp `.pdf`/`.docx` (`<= 5 MB`), xem trước PDF gốc và văn bản `raw_text`, đổi tên, đặt CV chính, đọc lại (`reparse`), xóa/lưu trữ | `/api/cv-profiles`, `/api/cv-profiles/[id]/reparse`, `GET /api/files/cv/[id]` |
| Ứng tuyển | Nộp đơn bằng CV đã lưu hoặc tệp CV mới kèm thư giới thiệu (`<= 3.000` ký tự), xem thanh tiến trình 5 bước, rút đơn | `POST /api/applications`, `GET /api/applications`, `PATCH /api/applications/[id]` |
| Phỏng vấn & thông báo | Xác nhận tham gia, từ chối hoặc đề nghị đổi giờ phỏng vấn; tải tệp `.ics`; xem và đánh dấu đã đọc thông báo | `PATCH /api/interviews/[id]`, `GET /api/interviews/[id]/ics`, `/api/notifications` |

### Không hỗ trợ (Ứng viên)
- Xem điểm `match_score`, xác suất 3 lớp, sao đánh giá, thẻ, lý do từ chối nội bộ, ghi chú HR hoặc phiếu chấm phỏng vấn (`hr-queries.ts:518-541`).
- Tự động đổ thông tin học vấn/kinh nghiệm từ tệp CV sang `candidate_profiles` khi tải tệp (tải CV chỉ trích `raw_text` và `extracted_skills`).
- Tự rút đơn sau khi đơn đã sang `accepted` hoặc `rejected`.

## 2. Chức năng phía Nhà tuyển dụng (`hr`)

| Nhóm | Khả năng hiện có | Điểm cuối / tệp xử lý |
|---|---|---|
| Xác thực công ty | Tra cứu Mã số thuế 10/13 số trên VietQR khi đăng ký; sửa giới thiệu, quy mô, phúc lợi, mạng xã hội, logo và ảnh bìa WebP | `GET /api/lookup/tax/[mst]`, `POST /api/auth/register`, `GET, PUT /api/companies`, `/api/media/upload` |
| Tin tuyển dụng | Tạo tin (`draft`/`active`), sửa, nhân bản tin nháp, đóng/mở lại kèm hạn mới, xóa/lưu trữ tin đã có đơn, chấm lại các đơn lệch `jd_hash` | `/api/jobs`, `/api/jobs/[id]`, `/api/jobs/[id]/{duplicate,rescore-all}` |
| Sàng lọc hồ sơ | Lọc phân trang theo tin, nhãn AI, trạng thái, ngày nộp, hồ sơ chưa xem; sắp xếp 8 kiểu; tìm nhanh `Ctrl/Cmd+K`; xem khung 360 độ 4 tab và tệp CV gốc; so sánh 2 - 3 ứng viên | `GET /api/applications`, `GET, POST /api/applications/[id]`, `components/hr/{applicant-detail,compare-dialog,cv-preview-dialog}.tsx` |
| Xử lý tuyển dụng | Chuyển trạng thái theo `HR_TRANSITIONS`, chấm 1 - 5 sao, gắn thẻ, viết/xóa ghi chú nội bộ, xem bảng phân cột Kanban | `PATCH /api/applications/[id]`, `/api/applications/[id]/notes`, `ung-vien-view.tsx` (`?view=kanban`) |
| Thao tác lô & xuất tệp | Chuyển trạng thái hàng loạt theo danh sách chọn (`<= 500` mã); xem trước (`dryRun`) và từ chối hàng loạt hồ sơ điểm thấp kèm tùy chọn gửi email SMTP; xuất CSV 15 cột | `POST /api/applications/bulk`, `GET /api/applications/export` |
| Phỏng vấn & thống kê | Đặt/dời/hủy lịch phỏng vấn (kiểm tra trùng giờ của HR), tải `.ics`, lưu phiếu chấm 4 tiêu chí, xem bảng KPI và phễu 5 bước từ 7 đến 90 ngày | `/api/interviews`, `/api/interviews/[id]`, `GET /api/hr/analytics`, `GET /api/ai/status` |

### Không hỗ trợ (Nhà tuyển dụng)
- Sửa `company_name` hoặc `address` sau khi công ty đã có `verified = true` (`app/api/companies/route.ts:68-78`).
- Kéo thả thẻ trên bảng Kanban để đổi trạng thái đơn (bấm thẻ sẽ mở khung 360 độ để kiểm tra điều kiện bắt buộc như lý do từ chối).
- Xuất tệp `.xlsx` (hệ thống xuất `.csv` UTF-8 có BOM để mở trong Excel).
- Tự động gửi email khi từ chối đơn lẻ qua `PATCH /api/applications/[id]` (chỉ gửi email ở thao tác hàng loạt khi bật `send_email = true`).

## 3. Ràng buộc chung toàn hệ thống

- Không có `middleware.ts`; mỗi Route Handler tự gọi `getSessionUser()` hoặc `requireHr()`.
- Tệp CV và ảnh tải lên nằm trong `web/storage/` ngoài `web/public/`; CV chỉ mở qua `GET /api/files/cv/[id]` có kiểm tra quyền.
- Mọi đơn ứng tuyển hợp lệ được ghi vào MongoDB cùng `cv_snapshot` trước khi gọi dịch vụ AI chấm điểm.

## 4. Yêu cầu phi chức năng định lượng

### 4.1. Thực thi trực tiếp trong mã nguồn và cấu hình

| Mã | Nhóm | Yêu cầu | Ngưỡng / giá trị | Nguồn (`file:line`) |
|---|---|---|---|---|
| <a id="nfr-01"></a>NFR-01 | Bảo mật | Cookie phiên `dv_token` ký HMAC-SHA256 và kiểm tra thời gian hằng | `HttpOnly`, `SameSite=Lax`, `Secure` ở production, hạn `7 ngày`; `JWT_SECRET >= 16` ký tự ở production; `crypto.timingSafeEqual` | `web/src/lib/db/server-auth.ts:9-24`, `store.ts:47-62,102-135` |
| <a id="nfr-02"></a>NFR-02 | Bảo mật | Giới hạn mã OTP 6 số đặt lại mật khẩu | Hạn OTP `10 phút`, hạn `reset_token` `10 phút`, chờ gửi lại `60 giây`, tối đa `5` lần nhập sai (`429`), băm HMAC-SHA256 | `web/src/lib/auth/password-reset.ts:8-14` |
| <a id="nfr-03"></a>NFR-03 | Bảo mật | Lưu mật khẩu một chiều và không lộ khóa bí mật trong Git | Mật khẩu `>= 6` ký tự, `scrypt` 32 byte; Gitleaks quét toàn bộ lịch sử commit và worktree đạt `0` phát hiện | `store.ts:59-70`, `docs/05-process/evidence/03_Gitleaks_Git.txt` |
| <a id="nfr-04"></a>NFR-04 | Phân quyền | Ẩn dữ liệu đánh giá nội bộ khỏi ứng viên và cô lập tệp CV | `0` trường điểm AI/sao/thẻ/ghi chú/feedback trong JSON ứng viên; header `Cache-Control: private, no-store` cho CV và `nosniff` cho ảnh | `web/src/lib/hr/hr-queries.ts:518-541`, `app/api/files/cv/[id]/route.ts` |
| <a id="nfr-05"></a>NFR-05 | Toàn vẹn tệp | Giới hạn tệp CV và ảnh tải lên | CV `.pdf`/`.docx` trong `(0 B; 5 MB]`, `raw_text <= 100.000` ký tự; ảnh `JPG/PNG/WebP` magic bytes `<= 10 MB`, `<= 64 MP`, nén WebP mục tiêu `180 KB` / `420 KB` | `app/api/cv-profiles/route.ts`, `ai-service/config.py:9-10`, `lib/files/media-specs.ts`, `image-optimizer.ts` |
| <a id="nfr-06"></a>NFR-06 | Toàn vẹn DB | Chống trùng dữ liệu ở tầng MongoDB | `users.email` unique, `ai_evaluations.application_id` unique, `candidate_profiles.user_id` unique, partial unique trên `applications(job_id, candidate_id)` loại trừ `withdrawn` | `web/src/lib/db/mongo-client.ts:87-162` |
| <a id="nfr-07"></a>NFR-07 | Chịu lỗi | Thời gian chờ và dự phòng khi gọi dịch vụ AI | HTTP timeout `30s` (`parse-cv`, `evaluate-fit`) và `2,5s` (`model-info`); lỗi mạng/5xx tự gọi `spawnSync cli.py` (`30s`, `maxBuffer 20 MB`) | `web/src/lib/db/ai-client.ts:40-45,116,160,183` |
| <a id="nfr-12"></a>NFR-12 | Tích hợp ngoài | Timeout và bộ nhớ đệm cho dịch vụ thứ ba | VietQR timeout `10s`, 1 retry, cache `7 ngày`; Provinces/Esgoo timeout `8s`, 1 retry, cache `24 giờ` (`>= 30` tỉnh); SMTP timeout `10/10/15s` | `web/src/lib/services/{tax-lookup,location-service,mail-service}.ts` |
| <a id="nfr-13"></a>NFR-13 | Giới hạn lô | Trần phân trang và xử lý hàng loạt | Tối đa `100` tin/trang, `200` đơn/trang, `100` thông báo/lượt, `500` mã đơn/lần bulk, `50` CV/lô batch AI; hạn nộp tính theo `Asia/Ho_Chi_Minh` | `app/api/{jobs,applications,notifications}/route.ts`, `applications/bulk/route.ts`, `ai-service/main.py:128` |

### 4.2. Đã đo kiểm thực nghiệm

| Mã | Nhóm | Yêu cầu | Kết quả đo | Nguồn |
|---|---|---|---|---|
| <a id="nfr-08"></a>NFR-08 | Độ tin cậy | Lưu đơn trước khi gọi AI; không lỗi dưới tải đọc đồng thời | `0/500` lỗi HTTP (`0,00%`) khi bắn 50 người dùng ảo x 10 yêu cầu | `app/api/applications/route.ts:165-258`, `docs/05-process/testing.md` |
| <a id="nfr-09"></a>NFR-09 | Hiệu năng API | Độ trễ phân vị 95 nhóm truy vấn chiếu trực tiếp `hr-queries.ts` `<= 500 ms` | Thực đo `p95 = 259,9 - 472,8 ms` qua 30 lượt/kịch bản trên 201 đơn | `docs/05-process/testing.md` |
| <a id="nfr-10"></a>NFR-10 | Hiệu năng trang | Thời gian phản hồi trang chính `<= 2,5 giây` | SSR `/` `306,0 ms`, `/viec-lam` `283,4 ms`, `/tai-khoan-demo` `414,8 ms` | `docs/05-process/testing.md` |
| <a id="nfr-11"></a>NFR-11 | Hiệu năng AI | Đọc CV chữ `<= 1,0s/CV`; OCR scan `<= 5,0s/trang` | Trung bình `0,23s/CV`; OCR `0,8 - 1,5s/trang` (timeout Tesseract `25s/trang`, cache `256` vector) | `layout_engine.py:461`, `fit_scorer.py:554-580` |
| <a id="nfr-14"></a>NFR-14 | Chất lượng AI | Tập Test độc lập 927 mẫu (`0%` trùng CV/JD): Accuracy `>= 70%`, `NDCG@5 >= 0,85` | Accuracy `72,71%`, Macro-F1 `0,7220`, 100 mẫu đạt `77,00%`, `NDCG@5 = 0,9192`, `Recall@5 = 89,05%` | `ai-service/models/best_cvjd_model/config.json` |
| <a id="nfr-15"></a>NFR-15 | Chất lượng mã | Mã nguồn web và AI không còn lỗi kiểu, linter; trùng lặp thấp | `tsc --noEmit` 0 lỗi; `ESLint` 167 tệp 0 lỗi; `Ruff` 8 tệp Python 0 lỗi; trùng lặp `jscpd` `0,30%` | `docs/05-process/evidence/01_ESLint.txt`, `02_Ruff.txt`, `06_JSCPD_Duplication.txt` |
