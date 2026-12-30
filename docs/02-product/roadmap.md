# Lộ trình và điều chỉnh phạm vi

> Mục đích: Ghi lại những hạng mục đã hoàn tất, 3 điểm điều chỉnh so với báo cáo phạm vi đầu kỳ và danh sách cải tiến mở cho giai đoạn sau.
> Nguồn: Báo cáo phạm vi đề tài, lịch sử commit Git (`34` commit) và trạng thái mã nguồn ngày 29/12/2026.
> Rà soát lần cuối: 2026-12-29

Chú thích: `Done` (đã chạy trong code) ; `Adjusted` (đã làm theo cách khác phù hợp hơn với dữ liệu thực) ; `Open` (hướng phát triển tiếp theo, chưa làm).
Quy mô ước lượng cho mục mở: `S` (~0,5 ngày) ; `M` (1 - 2 ngày) ; `L` (3+ ngày / hạ tầng).

## 1. Các mốc chính đã hoàn thành

- Chuyển toàn bộ lưu trữ runtime sang MongoDB thật (`dungviec_ai_recruitment`, 11 bộ sưu tập + `_system`, 28 chỉ mục) kèm tự động seed từ `database/mongodb_collections.json` (commit `456db37`).
- Huấn luyện đầu mạng `bge_m3_hybrid_head.pt` trên tập tách không giao thực thể (`0%` trùng CV/JD, 927 mẫu Test đạt Accuracy `72,71%`, `NDCG@5 = 0,9192`) và tích hợp bộ đọc PDF 2 cột + OCR Việt - Anh (`Tesseract` / `RapidOCR`).
- Bổ sung nhóm công cụ sàng lọc nhanh cho HR theo góp ý của GVHD: hộp lệnh `Ctrl/Cmd+K`, lọc khoảng ngày nộp, 8 kiểu sắp xếp và từ chối hàng loạt có xem trước `dryRun` + lọc email demo (commit `8f798b8`).
- Bổ sung quy trình quên mật khẩu OTP 6 số qua SMTP, nén ảnh WebP hai tầng (`<canvas>` + `sharp`), cô lập tệp trong `web/storage/` và trang `/tai-khoan-demo`.
- Vá 4 điểm kiểm tra bảo mật khi rà soát cuối kỳ (2026-12-28): kiểm tra `QT-01` trên nhánh `file_base64`, bỏ secret cứng + dùng `timingSafeEqual`, bật cờ `secure` cho cookie ở production và khóa `GET /api/ai/status` cho vai trò `hr`.

## 2. Ba điều chỉnh so với Báo cáo Phạm vi đầu kỳ

| Hạng mục ban đầu | Trạng thái | Cách thực hiện trong code | Lý do |
|---|---|---|---|
| Lọc việc làm theo thanh khoảng lương cứng (`UC-04`) | Adjusted | Lọc theo 3 mức kinh nghiệm kết hợp sắp xếp `Lương cao nhất` (`jobs-explorer.tsx`) | Nhiều tin để lương thỏa thuận (`salary_negotiable = true`); lọc khoảng số cứng làm ẩn các tin thỏa thuận. |
| Kéo thả thẻ trên bảng Kanban để đổi trạng thái (`UC-09`) | Adjusted | Bảng Kanban 6 cột ở chế độ xem; bấm thẻ mở khung 360 độ 4 tab để đổi trạng thái (`ung-vien-view.tsx`) | Chuyển sang `rejected` bắt buộc nhập lý do từ chối và hủy lịch phỏng vấn (`QT-08`); thao tác ở khung 360 độ tránh kéo nhầm khi thiếu dữ liệu bắt buộc. |
| Gọi `/api/v1/evaluate-fit-batch` khi bấm chấm lại tin (`UC-03`) | Adjusted | `/api/jobs/[id]/rescore-all` gọi tuần tự `/evaluate-fit` cho từng đơn lệch `jd_hash`, tái dùng `_emb_cache` của JD | Nếu 1 hồ sơ lỗi hoặc quá hạn chờ, các hồ sơ còn lại trong lượt chấm vẫn lưu được điểm. |

Ghi chú thêm: tuyến `/api/jobs/[id]/autofill-pool` từng ghi trong bản nháp README cũ không được cài đặt vì `mongodb_collections.json` đã seed sẵn 201 đơn và 202 hồ sơ CV từ bộ 200 CV PDF.

## 3. Các hạng mục mở cho hướng phát triển tiếp theo

| Hạng mục | Trạng thái | Quy mô | Ghi chú kỹ thuật |
|---|---|---|---|
| Chuyển 3 API đọc còn lại khỏi `readDb()` | Open | S | Đưa `/api/notifications`, `/api/interviews`, `/api/jobs?q=` sang truy vấn trực tiếp theo chỉ mục MongoDB giống `hr-queries.ts` để hạ `p95` dưới `300 ms`. |
| Nâng cấp băm mật khẩu salt ngẫu nhiên & đổi mật khẩu có xác nhận | Open | S | Đổi `store.ts:59-70` sang `scrypt` có salt 16 byte riêng mỗi user (kèm nhánh nâng cấp hash cũ khi đăng nhập) và bắt nhập mật khẩu cũ ở `PUT /api/auth/me`. |
| Giới hạn tần suất đăng nhập & thu hồi phiên | Open | M | Thêm rate-limit theo IP cho `/api/auth/login`, `/register`, tắt `/tai-khoan-demo` bằng cờ môi trường ở production và thêm bảng thu hồi phiên khi đổi mật khẩu/đăng xuất. |
| Bộ unit test / integration test tự động & CI | Open | M | Viết test tự động cho `status.ts`, `job-input.ts`, `interviews.ts`, `cv_parser.py`, `fit_scorer.py` và cấu hình GitHub Actions đo độ phủ mã nguồn (`>= 60%`). |
| Đóng gói Docker & hàng đợi chấm điểm bất đồng bộ | Open | L | Tạo `Dockerfile` + `docker-compose.yml` cho `web`, `ai-service`, `mongodb` và dùng hàng đợi nền khi cần OCR/chấm điểm hàng trăm CV cùng lúc. |
| Dọn 358 cảnh báo kiểu/import của Ruff | Open | S | Khi nâng chuẩn tối thiểu của `ai-service` lên Python 3.10+, chạy `ruff check --fix` để chuẩn hóa 297 khai báo kiểu nhóm `UP`. |
