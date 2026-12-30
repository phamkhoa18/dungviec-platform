# Tích hợp dịch vụ bên ngoài

> Mục đích: Liệt kê các dịch vụ mạng bên thứ ba mà `web/` giao tiếp, vị trí gọi trong mã nguồn, chính sách timeout/cache và tên biến cấu hình.
> Nguồn: `web/src/lib/services/{http-client,ttl-cache,tax-lookup,location-service,provinces-fallback,mail-service}.ts`.
> Rà soát lần cuối: 2026-12-29

Không có giá trị mật khẩu hay khóa thật nào được ghi lại bên dưới.

## Tổng hợp các tích hợp ngoài

| Dịch vụ | Tệp cài đặt | Điểm gọi trong ứng dụng | Biến môi trường | Timeout, cache & dự phòng |
|---|---|---|---|---|
| VietQR Business API (`https://api.vietqr.io/v2/business/{mst}`) | `lib/services/tax-lookup.ts` | `GET /api/lookup/tax/[mst]` (`requireActive = false`) và `POST /api/auth/register` (`requireActive = true`) | Không cần API key | `HttpClient` timeout `10s`, thử lại `1` lần; `TtlCache` lưu trên `globalThis` trong `7 ngày`. Mã `"00"` là hợp lệ, `"51"`/`"52"` là không tìm thấy (`404`); kiểm tra đang hoạt động bằng chuỗi bỏ dấu bắt đầu bởi `"nnt dang hoat dong"`. Khi đăng ký HR mà VietQR lỗi mạng, API trả `503` (không cho qua). |
| Provinces Open API & Esgoo | `lib/services/location-service.ts`, `provinces-fallback.ts` | `GET /api/locations/provinces` (`LocationPicker`) | Không cần API key | Gọi `https://provinces.open-api.vn/api/v2/` (`8s`, 1 retry) -> nếu lỗi hoặc trả `< 30` tỉnh thì gọi `https://esgoo.net/api-tinhthanh-new/1/0.htm` -> nếu vẫn lỗi thì trả mảng tĩnh `FALLBACK_PROVINCES` (34 tỉnh/thành). Cache bộ nhớ `24 giờ`. |
| Máy chủ SMTP (`nodemailer`) | `lib/services/mail-service.ts` | `POST /api/auth/forgot-password` (OTP), `POST /api/auth/reset-password` (báo thành công), `POST /api/applications/bulk` (từ chối hàng loạt khi `send_email = true`) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Timeout `10s` kết nối / `10s` greeting / `15s` socket; tự xóa khoảng trắng trong `SMTP_PASS`. Nếu thiếu `SMTP_USER` hoặc `SMTP_PASS`: luồng OTP trả `502` và không lưu bản ghi `password_resets`; luồng bulk reject trả cờ `smtp_configured: false` ở bước `dryRun`. |

## Chi tiết lọc email tài khoản mẫu khi gửi SMTP (`mail-service.ts:40-62`)

Hàm `isDemoOrSyntheticCandidateEmail()` chặn gửi thư thật ra ngoài cho các hồ sơ seed trong CSDL, gồm:
- Địa chỉ sai cú pháp email, hoặc thuộc các tên miền `@ungvien.vn`, `@example.com`, `@example.org`, `@test.local`, `@demo.local`.
- Đơn có `source === "demo_pool_200"` hoặc tệp CV khớp mẫu `/^CV_\d{3}_/`.
- 4 địa chỉ Gmail mẫu trong hàm `buildInitialDatabase()` (`minhanh.dev@gmail.com`, `hoangnam.da@gmail.com`, `quocbao.civil@gmail.com`, `thaovy.fe@gmail.com`).

Ghi chú: hàm `sendApplicationRejectionEmail` (gửi email cho 1 đơn lẻ) có định nghĩa trong `mail-service.ts` nhưng hiện không có Route Handler nào gọi tới; việc từ chối 1 đơn lẻ qua `PATCH /api/applications/[id]` chỉ gửi thông báo trong ứng dụng.
