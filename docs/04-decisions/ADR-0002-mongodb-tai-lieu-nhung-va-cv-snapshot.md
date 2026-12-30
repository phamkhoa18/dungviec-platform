# ADR-0002: Dùng MongoDB lưu tài liệu nhúng và bản chụp cv_snapshot

- Ngày: 2026-11-28 (đối chiếu commit `456db37` và `web/src/lib/db/mongo-client.ts`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Ở giai đoạn Báo cáo 2 đầu kỳ, kho mã có hai tệp phác thảo 6 bảng là `database/schema_postgres_baocao2.sql` và `database/schema_mongodb_baocao2.js`.
- Trong mã nguồn thực tế (`web/src/lib/db/types.ts`), nhiều thực thể chứa mảng và đối tượng lồng nhau: `applications.cv_snapshot`, `applications.status_history`, `ai_evaluations.history` và 6 mảng con của `candidate_profiles`.

## Quyết định

Sử dụng MongoDB (`dungviec_ai_recruitment`, 11 bộ sưu tập nghiệp vụ + `_system`) qua driver chính thức `mongodb ^7.9.1`. Mỗi tài liệu dùng khóa vật lý `_id` (`ObjectId`) kèm khóa nguyên `id` cấp từ `_system.counters` để nối 18 mối tham chiếu giữa các bộ sưu tập. Bản chụp văn bản và kỹ năng CV lúc nộp được nhúng thẳng vào `applications.cv_snapshot`.

## Hệ quả

- Mở hồ sơ 360 độ của một đơn đọc trực tiếp được `cv_snapshot` và `status_history` ngay cả khi ứng viên đã sửa hoặc xóa tệp CV gốc về sau.
- MongoDB không tự kiểm tra khóa ngoại liên bảng; dự án cũng không dùng Replica Set Transaction nên mọi kiểm tra tham chiếu đặt trong tầng dịch vụ TypeScript.
- Hai tệp `database/schema_*_baocao2.*` trở thành tư liệu lịch sử, không còn khớp với 11 bộ sưu tập đang chạy.

## Phương án đã cân nhắc

- Dùng PostgreSQL theo `database/schema_postgres_baocao2.sql`: không có thư viện `pg` hay `prisma` nào được cài trong `web/package.json`; tách các mảng lồng nhau của hồ sơ năng lực và lịch sử chấm điểm sang bảng phụ làm tăng số phép nối bảng.
- Lưu dữ liệu runtime trong tệp JSON trên đĩa: chỉ dùng `database/mongodb_collections.json` làm nguồn seed ban đầu khi DB trống (`store.ts:865-929`).
