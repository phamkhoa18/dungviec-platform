# ADR-0008: Lưu tệp trong web/storage/ ngoài public/ và nén ảnh WebP hai tầng

- Ngày: 2026-12 (đối chiếu `web/src/lib/files/{cv-storage,media-storage,media-specs,image-optimizer}.ts`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Tệp CV của ứng viên chứa thông tin liên hệ cá nhân nên không được phép mở tự do qua đường dẫn tĩnh.
- Ảnh đại diện, logo và ảnh bìa người dùng chọn từ máy tính thường nặng từ vài MB đến `10 MB`.

## Quyết định

Đặt toàn bộ tệp tải lên vào `web/storage/cvs/` và `web/storage/media/<kind>/` bên ngoài `web/public/` (bắt đầu áp dụng từ mốc di trú `schema_version = 3` trong `store.ts:785-833`). Tệp CV chỉ stream qua `GET /api/files/cv/[id]` sau khi kiểm tra chủ sở hữu hoặc HR có đơn liên quan. Ảnh tải lên được nén thử sang WebP trên `<canvas>` trình duyệt trước khi gửi và được `sharp` kiểm tra lại magic bytes (`JPG/PNG/WebP`), xoay EXIF, xóa metadata, chuẩn hóa kích thước và nén WebP lần hai trên máy chủ.

## Hệ quả

- Người ngoài hoặc HR công ty khác không thể đoán URL để tải CV (`401` / `403`); dung lượng ảnh lưu trên đĩa giảm xuống dưới mục tiêu `180 KB` (avatar/logo) hoặc `420 KB` (ảnh bìa).
- Tệp nằm trên ổ đĩa cục bộ của tiến trình Next.js; nếu chạy nhiều instance song song sẽ cần chuyển sang ổ đĩa mạng hoặc kho đối tượng chuẩn S3.

## Phương án đã cân nhắc

- Lưu tệp trong `web/public/uploads/`: Next.js phục vụ tĩnh không qua kiểm tra quyền của ứng dụng.
- Dùng dịch vụ đám mây bên ngoài (S3 / Cloudinary): phát sinh cấu hình tài khoản trả phí khi chấm và chạy lại đồ án cục bộ.
