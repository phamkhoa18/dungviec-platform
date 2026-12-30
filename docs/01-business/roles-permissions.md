# Vai trò và phân quyền

> Mục đích: Mô tả mô hình vai trò trong `users.role`, các hàm kiểm tra quyền ở phía máy chủ và ranh giới dữ liệu giữa Ứng viên với Nhà tuyển dụng.
> Nguồn: `web/src/lib/db/types.ts:7`, `web/src/lib/db/server-auth.ts`, `web/src/lib/hr/hr-server.ts`, `web/src/lib/hr/hr-queries.ts:518-541,929-965`, `web/src/app/api/auth/login/route.ts:34`.
> Rà soát lần cuối: 2026-12-29

## 1. Mô hình vai trò

Kiểu `UserRole` trong `web/src/lib/db/types.ts:7` khai báo 3 giá trị, không có bảng phân quyền động trong CSDL:

| Vai trò | Cách tạo tài khoản | Phạm vi dữ liệu | Hiện trạng trong code |
|---|---|---|---|
| `candidate` | Tự đăng ký tại `/dang-ky` (mọi giá trị `role !== "hr"` đều quy về `candidate`) | Hồ sơ năng lực, tệp CV, đơn ứng tuyển, lịch phỏng vấn và thông báo của chính `user.id` đó | Đầy đủ giao diện và API |
| `hr` | Tự đăng ký tại `/dang-ky` kèm Mã số thuế hoạt động trên VietQR (hoặc tài khoản seed) | Công ty có `hr_user_id === user.id`, cùng các tin, đơn, ghi chú và lịch phỏng vấn thuộc công ty đó | Đầy đủ giao diện và API |
| `admin` | Không thể tự đăng ký qua `/api/auth/register` | Chưa có trang giao diện hay Route Handler quản trị riêng | Dự phòng trong kiểu dữ liệu; chỗ duy nhất đọc `"admin"` là `login/route.ts:34` (bỏ qua kiểm tra khớp tab vai trò khi đăng nhập) |

## 2. Các hàm kiểm tra quyền phía máy chủ

Dự án không dùng `middleware.ts`. Mọi Route Handler trong `web/src/app/api/**` tự gọi một trong các hàm sau:

| Hàm | Vị trí | Quy tắc trả mã lỗi |
|---|---|---|
| `getSessionUser()` | `web/src/lib/db/server-auth.ts:11` | Đọc cookie `dv_token`, kiểm tra chữ ký HMAC bằng `timingSafeEqual` và nạp lại `users` từ MongoDB. Trả `null` nếu thiếu cookie, chữ ký sai hoặc hết hạn 7 ngày. |
| `requireHr()` | `web/src/lib/hr/hr-server.ts:34` | Không có phiên -> `401`; `user.role !== "hr"` -> `403`; hợp lệ -> trả kèm `db`, `user` và `company` của HR. |
| `ownsJob(job, userId, company)` | `web/src/lib/hr/hr-server.ts:48` | Hợp lệ khi `job.hr_user_id === userId` hoặc `(company && job.company_id === company.id)`. |
| `findOwnedApplication(...)` | `web/src/lib/hr/hr-server.ts:54` | Không tìm thấy đơn -> `404`; tìm thấy nhưng `!ownsJob` -> `403`. |
| `getCvForDownloadFast(...)` | `web/src/lib/hr/hr-queries.ts:929` | Mở tệp CV khi người gọi là chủ CV (`cv.user_id === user.id`) hoặc là `hr` sở hữu một tin có đơn ứng tuyển trỏ tới `cv_profile_id` đó. |

Quy ước chung: chưa đăng nhập trả `401`; đã đăng nhập nhưng sai vai trò hoặc khác công ty trả `403` (riêng `GET /api/applications/[id]` khi `candidate` hỏi mã đơn của người khác trả `404` để không lộ sự tồn tại của mã đơn).

## 3. Ma trận truy cập dữ liệu nhạy cảm

| Dữ liệu | Khách | Ứng viên (đơn của mình) | HR sở hữu tin | HR công ty khác |
|---|---|---|---|---|
| Tin tuyển dụng `active` còn hạn | Xem | Xem, nộp đơn | Xem, sửa, đóng, lưu trữ | Chỉ xem phần công khai |
| Tin `draft` hoặc `archived` | `404` | `404` | Xem, sửa, khôi phục | `404` / `403` |
| Mã số thuế `companies.tax_code` | Ẩn ở `GET /api/companies` | Ẩn | Xem trên `myCompany` | Ẩn |
| Tệp CV gốc (`/api/files/cv/[id]`) | `401` | Xem / tải CV của mình | Xem / tải CV của đơn nộp vào tin mình | `403` |
| Điểm AI, xác suất, kỹ năng thiếu (`ai_evaluations`) | Không | Bị cắt bỏ hoàn toàn | Xem, bấm chấm lại | `403` |
| Sao (`rating`), thẻ (`tags`), `rejection_reason`, ghi chú (`application_notes`) | Không | Bị cắt bỏ hoàn toàn | Xem, ghi (xóa ghi chú chỉ cho tác giả) | `403` |
| Phiếu chấm phỏng vấn (`interviews.feedback`) | Không | Trả `null` | Xem, chấm điểm | `403` |
