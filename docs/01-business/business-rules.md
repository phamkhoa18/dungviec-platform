# Quy tắc nghiệp vụ

> Mục đích: Bảng tra cứu các điều kiện kiểm tra đầu vào, máy trạng thái, công thức điểm AI và giới hạn nghiệp vụ kèm vị trí thực thi.
> Nguồn: `web/src/app/api/**`, `web/src/lib/{db,auth,hr,recruitment,files,services}/**`, `ai-service/services/{cv_parser,layout_engine,fit_scorer}.py`.
> Rà soát lần cuối: 2026-12-29

Mỗi dòng gồm: Mã / Quy tắc -> Mô tả điều kiện và mã lỗi -> Tệp thực thi (`file:line`).

## 1. Tệp tải lên và hồ sơ CV (`QT-01`, `QT-12`)

| Quy tắc | Mô tả | Thực thi tại |
|---|---|---|
| `QT-01` Định dạng và kích thước CV | Chỉ nhận `.pdf` hoặc `.docx`, kích thước `> 0 B` và `<= 5.242.880 B` (`5 MB`) cho cả multipart và JSON `file_base64`; nhánh `raw_text <= 100.000` ký tự. Máy chủ gọi AI đọc thử trước khi lưu xuống `web/storage/cvs/`. Vi phạm trả `400`. | `web/src/app/api/cv-profiles/route.ts` (`validateCvFile`), `app/api/applications/route.ts:141-155`, `ai-service/services/cv_parser.py:25-37` |
| `QT-01b` Kiểm tra ảnh và nén WebP | Ảnh `avatar`, `company_logo`, `company_cover` tối đa `10 MB`, kiểm tra magic bytes đầu tệp chỉ nhận `JPEG`, `PNG`, `WebP` (chặn `SVG`, `GIF`), giới hạn `limitInputPixels: 64_000_000`, xoay EXIF, xóa metadata và nén WebP mục tiêu `180 KB` (avatar `512x512` cover, logo `512x512` contain) hoặc `420 KB` (bìa `1600x640`). Tệp ảnh cũ trên đĩa tự bị xóa khi thay mới. | `web/src/lib/files/media-specs.ts`, `image-optimizer.ts`, `app/api/media/upload/route.ts` |
| `QT-12b` Ẩn mềm CV đã dùng nộp đơn | Khi xóa CV chưa gắn với đơn nào thì xóa bản ghi và tệp vật lý; nếu CV đã được tham chiếu trong `applications` thì chỉ đặt `cv_profiles.archived = true` và chuyển cờ `is_default` sang CV còn lại. | `web/src/app/api/cv-profiles/route.ts:160-205` |

## 2. Doanh nghiệp và tin tuyển dụng (`QT-02`, `QT-03`, `QT-07`, `QT-12`)

| Quy tắc | Mô tả | Thực thi tại |
|---|---|---|
| `QT-03` Xác thực MST khi đăng ký HR | Đăng ký `role = "hr"` bắt buộc có MST 10 hoặc 13 chữ số tra cứu được trên VietQR với trạng thái bắt đầu bằng `"NNT đang hoạt động"` (`404`/`422`/`503` nếu không đạt) và chưa trùng `tax_code` trong `companies` (`409 DUPLICATE_TAX_CODE`). Khi `verified = true`, `PUT /api/companies` khóa sửa `company_name` và `address`. | `web/src/app/api/auth/register/route.ts:52-118`, `lib/services/tax-lookup.ts`, `app/api/companies/route.ts:68-78` |
| `QT-12a` Điều kiện đăng và lưu trữ tin | Tin `draft` chỉ cần tiêu đề `>= 3` ký tự. Tin `active` cần thêm tỉnh/thành, mô tả `>= 20` ký tự, `1..25` kỹ năng bắt buộc, `deadline` (`YYYY-MM-DD`) từ hôm nay trở đi và `salary_min <= salary_max`. Xóa tin đã có đơn chỉ chuyển trạng thái sang `archived`. | `web/src/lib/hr/job-input.ts`, `app/api/jobs/[id]/route.ts:124-156` |
| `QT-02b` Tự đóng tin quá hạn | `enforceJobDeadlines()` so sánh `deadline < ngày_hiện_tại` theo múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`) trong các lượt đọc để chuyển tin `active` quá hạn sang `closed` và gán `closed_at`. Tin khác `active` hoặc quá hạn không nhận đơn mới (`400`). | `web/src/lib/db/store.ts:1084-1128`, `app/api/applications/route.ts:109-120` |
| `QT-07` Mã băm `jd_hash` và điểm cũ | `jd_hash` là 16 ký tự hex đầu của `SHA-1(title, jd_text, requirements, sorted(required_skills))`. Khi sửa tin làm đổi `jd_hash`, các bản ghi `ai_evaluations` có `jd_hash` khác bị đánh dấu `ai_is_stale = true`. Chấm lại đơn đẩy điểm cũ vào `history` (giữ tối đa 10 lần). | `web/src/lib/db/store.ts:727-731`, `lib/hr/hr-server.ts:191-259` |

## 3. Đơn ứng tuyển, trạng thái và từ chối hàng loạt (`QT-02`, `QT-06`, `QT-08`, `QT-09`)

| Quy tắc | Mô tả | Thực thi tại |
|---|---|---|
| `QT-02a` Chống nộp trùng có điều kiện | Cặp `(job_id, candidate_id)` có partial unique index trên các trạng thái `pending`, `reviewing`, `interviewing`, `offered`, `accepted`, `rejected`, `shortlisted`. Đơn trùng trả `409`; đơn đã `withdrawn` nằm ngoài chỉ mục nên ứng viên được nộp lại. | `web/src/lib/db/mongo-client.ts:107-125`, `app/api/applications/route.ts:122-135` |
| `QT-06` Chụp `cv_snapshot` và bảo toàn đơn | Lúc nộp đơn, hệ thống ghi `applications` (`pending`), bản chụp `cv_snapshot` và thông báo HR xuống MongoDB trước khi gọi AI. Nếu cả HTTP `:8008` và `cli.py` đều lỗi, hệ thống lưu `ai_evaluations` với `evaluation_status = "pending_evaluation"`, `match_score = 0`. | `web/src/app/api/applications/route.ts:165-258`, `lib/hr/hr-server.ts:159-171` |
| `QT-08` Chuyển trạng thái đơn & hủy lịch PV | HR chỉ chuyển theo `HR_TRANSITIONS`: `pending -> reviewing/interviewing/rejected`; `reviewing -> interviewing/offered/rejected/pending`; `interviewing -> offered/rejected/reviewing`; `offered -> accepted/rejected/interviewing`; `accepted -> offered`; `rejected -> reviewing`; `withdrawn -> không chuyển`. Chuyển sang `rejected` bắt buộc có `rejection_reason` (`<= 200` ký tự). Ứng viên chỉ rút đơn từ `pending`, `reviewing`, `interviewing`, `offered`. Khi đơn sang `rejected` hoặc `withdrawn`, mọi lịch phỏng vấn `scheduled` của đơn tự chuyển sang `cancelled`. | `web/src/lib/recruitment/status.ts:89-141`, `lib/hr/hr-server.ts:93-158` |
| `QT-09` Bảo vệ đơn khi từ chối hàng loạt | Chế độ `mode = "unsuitable"` mặc định chỉ xét đơn đã có điểm AI ở `pending` hoặc `reviewing`; đơn ở `interviewing`/`offered`/`accepted` được xếp vào `protected_count` và không bị đổi. Khi gửi email từ chối qua SMTP, `isDemoOrSyntheticCandidateEmail()` tự bỏ qua email mẫu (`@ungvien.vn`, `@example.com`, `@test.local`, nguồn `demo_pool_200`, CV `CV_xxx_`). | `web/src/lib/hr/hr-queries.ts` (`runBulkApplicationsFast`), `lib/services/mail-service.ts:40-62` |

## 4. Chấm điểm AI và phân quyền dữ liệu (`QT-04`, `QT-05`)

| Quy tắc | Mô tả | Thực thi tại |
|---|---|---|
| `QT-04` Công thức điểm `S` và 3 nhánh hòa trộn | Đầu mạng `_BGEM3HybridHead` tính `nn_score` từ `softmax(logits / 3.2)` nhân `[1.0, 0.9, 1.0]`. Điểm mục tiêu kết hợp `22%` `nn_score` + `78%` `struct_s` (riêng trường hợp JD có kỹ năng cứng rời rạc mà CV khớp `0` kỹ năng và `0` điểm thành phần thì bỏ qua `nn_score`, khóa trong `0,035..0,21` tức `3,5..21` điểm). Xác suất hiển thị được tổng hợp lại để `S = round(100 * (P_good + 0.5 * P_pot), 2)`. Nhãn: `>= 70` `Good Fit`, `50..69` `Potential Fit`, `< 50` `No Fit`. AI chỉ gợi ý xếp hạng. | `ai-service/services/fit_scorer.py:892-960`, `web/src/lib/ai-thresholds.ts:8-28` |
| `QT-05` Phân quyền công ty & ẩn điểm AI | HR chỉ thao tác trên tin và đơn có `job.hr_user_id === user.id || job.company_id === company.id` (`ownsJob`, sai quyền trả `403`). JSON trả cho `candidate` cắt bỏ `ai_evaluation`, `rating`, `tags`, `hr_notes`, `notes`, `rejection_reason`, ghi chú trong `status_history` và `interview.feedback`. Tệp CV gốc chỉ mở qua `/api/files/cv/[id]` cho chủ CV hoặc HR của đơn liên quan. | `web/src/lib/hr/hr-server.ts:34-68`, `hr-queries.ts:518-541,929-965`, `app/api/files/cv/[id]/route.ts` |

## 5. Lịch phỏng vấn và khôi phục mật khẩu (`QT-10`, `QT-11`)

| Quy tắc | Mô tả | Thực thi tại |
|---|---|---|
| `QT-10` Ràng buộc và xung đột lịch phỏng vấn | Thời lượng `15..480` phút, giờ hẹn không ở quá khứ (dung sai 5 phút), bắt buộc có link họp hoặc địa điểm, không tạo trên đơn `rejected`/`withdrawn`/`accepted`. Trùng khung giờ với lịch `scheduled` khác của cùng `hr_user_id` trả `409 { conflict: true }` trừ khi gửi `force = true`. Lịch `cancelled`/`no_show` khóa sửa; lịch `completed` chỉ sửa được `feedback`; gửi `feedback` tự chuyển lịch `scheduled` sang `completed`. | `web/src/lib/hr/interviews.ts:19-84`, `app/api/interviews/route.ts`, `app/api/interviews/[id]/route.ts` |
| `QT-11` Giới hạn OTP đặt lại mật khẩu | OTP 6 số sinh bằng `crypto.randomInt`, lưu `HMAC-SHA256(secret, "otp:<email>:<otp>")`, hạn `10 phút`, chờ gửi lại `60 giây` (`429`), tối đa `5` lần nhập sai (lần 5 đốt mã, `429`), chỉ ghi DB sau khi gửi SMTP thành công (`502` nếu lỗi). | `web/src/lib/auth/password-reset.ts`, `app/api/auth/{forgot-password,verify-reset-otp,reset-password}/route.ts` |
