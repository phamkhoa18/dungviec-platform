# ADR-0004: Kết hợp truy vấn trực tiếp hr-queries.ts với kho tài liệu store.ts

- Ngày: 2026-12 (đối chiếu `web/src/lib/db/store.ts` và `web/src/lib/hr/hr-queries.ts`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Tầng dữ liệu ban đầu trong `store.ts` dùng `readDb()` nạp cả 11 bộ sưu tập vào bộ nhớ và `writeDb()` đối chiếu bản chụp để phát lệnh `bulkWrite` tuần tự qua `enqueueWrite`. Cách này đơn giản cho việc auto-seed và di trú lược đồ nhưng chậm khi lọc danh sách hàng trăm đơn ứng tuyển.

## Quyết định

Chuyển các đường đọc/ghi có khối lượng dữ liệu lớn sang truy vấn chiếu (`projection`), lọc, phân trang và `bulkWrite` trực tiếp trên MongoDB tại `web/src/lib/hr/hr-queries.ts` (`listApplicationsFast`, `getApplicationDetailFast`, `getApplicationNotesFast`, `getCvForDownloadFast`, `getHrAnalyticsFast`, `runBulkApplicationsFast`). Giữ `store.ts` cho các thao tác ghi đơn lẻ và khởi tạo DB.

## Hệ quả

- Nhóm API đi qua `hr-queries.ts` đạt độ trễ `p95 = 259,9 - 472,8 ms` trên 201 đơn ứng tuyển (`docs/05-process/testing.md`).
- Tồn tại hai kiểu truy cập dữ liệu trong cùng dự án. Ba API chưa chuyển sang truy vấn trực tiếp (`/api/notifications`, `/api/interviews`, `/api/jobs?q=`) vẫn gọi `readDb()` nên có `p95 = 672 - 882 ms` trên `next dev`.

## Phương án đã cân nhắc

- Giữ `readDb()` cho toàn bộ 33 Route Handler: độ trễ lọc ứng viên và thống kê vượt ngưỡng cam kết `500 ms` khi số hồ sơ tăng.
- Viết lại toàn bộ 33 Route Handler và bỏ `store.ts`: tốn nhiều công sửa các luồng seed/migration đang chạy ổn định ở cuối kỳ.
