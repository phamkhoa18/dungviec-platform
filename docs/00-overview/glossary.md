# Thuật ngữ dự án

> Mục đích: Giải thích các thuật ngữ nghiệp vụ và kỹ thuật xuất hiện trong mã nguồn kèm vị trí định nghĩa.
> Nguồn: `web/src/lib/db/types.ts`, `web/src/lib/db/store.ts`, `web/src/lib/hr/hr-server.ts`, `ai-service/services/layout_engine.py`, `ai-service/services/fit_scorer.py`.
> Rà soát lần cuối: 2026-12-29

## Thuật ngữ nghiệp vụ

| Thuật ngữ | Ý nghĩa | Mã nguồn |
|---|---|---|
| `cv_snapshot` | Bản chụp văn bản `raw_text`, kỹ năng và tên tệp CV nhúng trực tiếp vào `applications` ngay lúc ứng viên nộp đơn để không bị lệch khi ứng viên sửa hoặc xóa CV về sau. | `web/src/lib/db/types.ts:190-200`, `web/src/lib/hr/hr-server.ts:159-171` |
| `jd_hash` | 16 ký tự hex đầu của mã băm `SHA-1` tính trên `(title, jd_text, requirements, sorted(required_skills))`. Dùng phát hiện điểm AI cũ khi HR sửa nội dung tin tuyển dụng. | `web/src/lib/db/store.ts:727-731` |
| `ai_is_stale` / `stale_count` | Cờ và bộ đếm các đơn chưa rút có `ai_evaluation.jd_hash !== job.jd_hash`, báo cho HR bấm chấm lại (`/rescore-all`). | `web/src/lib/hr/hr-queries.ts`, `web/src/app/api/jobs/[id]/rescore-all/route.ts` |
| Điểm phù hợp `S` | Điểm liên tục từ `0` đến `100`, tính theo `round(100 * (P_good + 0.5 * P_pot), 2)`. Gán nhãn `Good Fit` (`>= 70`), `Potential Fit` (`50..69`), `No Fit` (`< 50`). | `ai-service/services/fit_scorer.py:940-960`, `web/src/lib/ai-thresholds.ts:8-28` |
| `pending_evaluation` | Trạng thái của bản ghi `ai_evaluations` khi cả hai kênh gọi AI (HTTP `:8008` và `cli.py`) đều lỗi lúc nộp đơn; đơn vẫn được giữ ở `pending` để HR chấm lại sau. | `web/src/app/api/applications/route.ts:232-257` |
| `ocr_required` | Cờ bật thành `true` khi tổng văn bản `raw_text` đọc được từ tệp CV ngắn hơn `30` ký tự, cảnh báo HR mở xem trực tiếp tệp PDF gốc. | `ai-service/services/cv_parser.py:68` |
| `HR_TRANSITIONS` | Bảng ánh xạ các bước chuyển trạng thái đơn hợp lệ mà HR được phép thực hiện trên 7 trạng thái của `ApplicationStatus`. | `web/src/lib/recruitment/status.ts:96-104` |
| `shortlisted` | Trạng thái cũ trong dữ liệu đời đầu; hàm `normalizeStatus()` và bước di trú `schema_version = 2` tự quy đổi về `interviewing`. | `web/src/lib/recruitment/status.ts:89-93`, `store.ts:751` |
| `protected_count` | Số đơn đã vào vòng `interviewing`, `offered` hoặc `accepted` được tự động bỏ qua và giữ nguyên khi HR chạy từ chối hàng loạt theo điểm AI. | `web/src/lib/hr/hr-queries.ts` (`runBulkApplicationsFast`) |

## Thuật ngữ kỹ thuật

| Thuật ngữ | Ý nghĩa | Mã nguồn |
|---|---|---|
| `dv_token` | Cookie phiên `HttpOnly` có định dạng `base64url(payload).base64url(HMAC-SHA256)`, thời hạn 7 ngày, không lưu bảng session trong CSDL. | `web/src/lib/db/server-auth.ts:9`, `store.ts:102-135` |
| `_system` | Bộ sưu tập kỹ thuật thứ 12 trong MongoDB, lưu tài liệu `counters` (cấp khóa nguyên `id` tăng dần cho 11 bảng) và `meta` (`schema_version = 3`, `catalog_version = 6`). | `web/src/lib/db/mongo-client.ts:31`, `store.ts:907-917` |
| `readDb` / `writeDb` | Cơ chế nạp 11 bộ sưu tập vào bộ nhớ, đối chiếu thay đổi và ghi `bulkWrite` tuần tự qua hàng đợi `enqueueWrite` trong tiến trình Node.js. | `web/src/lib/db/store.ts:884,1000-1105` |
| `hr-queries.ts` | Mô-đun truy vấn chiếu (`projection`), phân trang và `bulkWrite` trực tiếp lên MongoDB cho các API tải lớn của HR, bỏ qua `readDb()`. | `web/src/lib/hr/hr-queries.ts` |
| `_find_column_split` | Hàm quét trục ngang `X` từ `18%` đến `78%` trang PDF tìm khe trắng rộng `>= 6 pt` để tách CV 2 cột và bác bỏ cột giả chỉ chứa ngày tháng. | `ai-service/services/layout_engine.py:129-190` |
| `_BGEM3HybridHead` | Đầu mạng PyTorch `2.096.356` tham số nạp từ `bge_m3_hybrid_head.pt`, kết hợp hai vector `BAAI/bge-m3` (`2.048` chiều) với 18 đặc trưng cấu trúc qua cổng Sigmoid `1.120` chiều. | `ai-service/services/fit_scorer.py:421-462` |
| `autofill-pool` (không tồn tại) | Từng được nhắc trong bản nháp README cũ nhưng không có route hay nút giao diện trong mã nguồn; tổng số tệp `route.ts` thực tế là `33`. | `docs/02-product/roadmap.md` |
