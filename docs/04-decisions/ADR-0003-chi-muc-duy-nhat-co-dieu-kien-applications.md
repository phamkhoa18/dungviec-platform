# ADR-0003: Dùng partial unique index trên applications(job_id, candidate_id)

- Ngày: 2026-12 (đối chiếu `web/src/lib/db/mongo-client.ts:107-125`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Quy tắc `QT-02` yêu cầu mỗi ứng viên chỉ có tối đa một đơn đang hiệu lực trên một tin tuyển dụng, kể cả khi gửi hai request nộp đơn sát nhau.
- Quy tắc `QT-08` cho phép ứng viên tự rút đơn (`status = "withdrawn"`) rồi nộp lại đơn mới bằng bản CV khác nếu tin vẫn còn hạn, đồng thời phải giữ lại lịch sử đơn đã rút.

## Quyết định

Tạo chỉ mục `unique` trên `{ job_id: 1, candidate_id: 1 }` của bộ sưu tập `applications` kèm `partialFilterExpression` chỉ lọc các trạng thái `pending`, `reviewing`, `interviewing`, `offered`, `accepted`, `rejected`, `shortlisted` (`mongo-client.ts:107-125`). Trạng thái `withdrawn` nằm ngoài phạm vi chỉ mục.

## Hệ quả

- MongoDB chặn ghi đơn trùng ở tầng chỉ mục khi hai request chạy đồng thời, còn ứng viên đã rút đơn vẫn nộp lại được mà không phải xóa bản ghi cũ.
- Nếu sau này thêm một giá trị mới vào `ApplicationStatus`, phải cập nhật đồng bộ mảng trạng thái trong `partialFilterExpression`.

## Phương án đã cân nhắc

- Chỉ kiểm tra trùng bằng truy vấn `find` trong `app/api/applications/route.ts` mà không có unique index: có thể lọt hai đơn khi hai request đến cùng lúc.
- Đặt unique index toàn phần không có `partialFilterExpression` (như trong tệp cũ `database/schema_mongodb_baocao2.js`): chặn mất trường hợp nộp lại sau khi rút đơn.
