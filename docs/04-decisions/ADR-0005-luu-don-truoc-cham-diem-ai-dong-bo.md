# ADR-0005: Lưu đơn trước khi chấm điểm AI đồng bộ kèm trạng thái pending_evaluation

- Ngày: 2026-12 (đối chiếu `web/src/app/api/applications/route.ts:165-258`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Nhà tuyển dụng muốn thấy điểm xếp hạng ngay sau khi ứng viên nộp đơn, nhưng lời gọi sang dịch vụ AI Python có thể gặp timeout hoặc lỗi môi trường.

## Quyết định

Trong `POST /api/applications`, máy chủ ghi tài liệu `applications` (`status = "pending"`), bản chụp `cv_snapshot` và thông báo `application_new` xuống MongoDB trước (`writeDb`), sau đó mới gọi `scoreApplication()` đồng bộ trong cùng request (timeout `30s`). Nếu bước gọi AI ném ngoại lệ ở cả HTTP `:8008` và `cli.py`, khối `catch` ghi bản ghi `ai_evaluations` với `evaluation_status = "pending_evaluation"` và vẫn trả `HTTP 200` cho ứng viên.

## Hệ quả

- Không mất đơn ứng tuyển khi dịch vụ AI ngừng phản hồi; HR có thể bấm chấm lại đơn lẻ hoặc `/rescore-all` sau khi dịch vụ AI chạy lại.
- Không phải dựng thêm Redis hay tiến trình worker hàng đợi nền.
- Ở lần gọi đầu tiên lúc mô hình mới nạp lạnh, request nộp đơn của ứng viên có thể chờ tới gần ngưỡng timeout `30 giây`.

## Phương án đã cân nhắc

- Chấm điểm xong mới lưu đơn: nếu AI lỗi thì ứng viên bị mất thao tác nộp đơn.
- Đẩy toàn bộ việc chấm điểm sang hàng đợi bất đồng bộ (Redis / Celery): thêm thành phần hạ tầng ngoài phạm vi đồ án 1 sinh viên.
