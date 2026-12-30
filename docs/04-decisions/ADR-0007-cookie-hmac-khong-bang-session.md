# ADR-0007: Dùng cookie HttpOnly tự ký HMAC-SHA256 không lưu bảng session

- Ngày: 2026-11 / cập nhật vá bảo mật 2026-12-28 (`web/src/lib/db/store.ts:47-62,102-135`, `server-auth.ts:9-24`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Ứng dụng Next.js cùng phục vụ giao diện và `/api/*` trên một origin, cần phiên đăng nhập gọn nhẹ cho hai vai trò `candidate` và `hr` mà không lộ token cho mã JavaScript phía trình duyệt.

## Quyết định

Tự ký token không trạng thái định dạng `base64url(JSON_payload).base64url(HMAC_SHA256)` bằng khóa `JWT_SECRET` (`>= 16` ký tự ở production), lưu trong cookie `dv_token` (`HttpOnly`, `SameSite=Lax`, `Secure` ở production, `maxAge = 7 ngày`). Khi xác thực, `verifySessionToken` so chữ ký bằng `crypto.timingSafeEqual` và `getSessionUser()` đọc lại bản ghi `users` từ MongoDB.

## Hệ quả

- Không cần thư viện JWT ngoài hay bảng `sessions` trên CSDL; mã JavaScript trên trang không đọc được `dv_token`.
- Đăng xuất (`POST /api/auth/logout`) chỉ xóa cookie trên trình duyệt hiện tại, không thể thu hồi sớm một token đã cấp trên thiết bị khác trước hạn 7 ngày trừ khi đổi `JWT_SECRET`.

## Phương án đã cân nhắc

- Lưu token trong `localStorage` và gửi qua header `Authorization`: dễ bị đọc nếu xảy ra lỗi XSS trên trình duyệt.
- Lưu bảng phiên `sessions` trong MongoDB để thu hồi tức thời: chưa triển khai trong phạm vi hiện tại (ghi nhận tại `docs/02-product/roadmap.md`).
