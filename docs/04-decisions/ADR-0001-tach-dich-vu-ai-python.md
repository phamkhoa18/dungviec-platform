# ADR-0001: Tách dịch vụ AI Python cổng 8008 kèm cầu nối dự phòng cli.py

- Ngày: 2026-11 (dựng lại từ mã nguồn `ai-service/` và `web/src/lib/db/ai-client.ts`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Ứng dụng web chạy trên Node.js / Next.js (`web/`), trong khi khâu đọc tọa độ dòng PDF 2 cột, tiền xử lý ảnh OCR và suy luận mô hình `BAAI/bge-m3` cần các thư viện Python (`PyMuPDF`, `OpenCV`, `RapidOCR`, `PyTorch`, `Transformers`).
- Đề tài đặt giới hạn không gửi tệp CV chứa thông tin cá nhân ra API LLM thương mại bên ngoài.
- Khi chạy thử trên máy phát triển, đôi khi người chạy chỉ bật `npm run dev` mà quên mở tiến trình Python cổng `8008`.

## Quyết định

Tách riêng thư mục `ai-service/` chạy FastAPI/Uvicorn tại `127.0.0.1:8008` (`ai-service/main.py`). Phía Next.js gọi HTTP qua `web/src/lib/db/ai-client.ts` (timeout `30s`); nếu kết nối HTTP lỗi hoặc trả `5xx`, `ai-client.ts` tự gọi `spawnSync` sang `ai-service/cli.py` qua `stdin/stdout` JSON dùng chung các hàm `handle_*` của `main.py`.

## Hệ quả

- Khi cổng `8008` đang chạy, checkpoint và bộ đệm `_emb_cache` (256 vector) được giữ trong RAM nên tốc độ chấm ấm dưới `1 giây`.
- Khi cổng `8008` tắt, luồng tải CV và nộp đơn vẫn chạy được qua `cli.py`, nhưng mỗi lượt gọi tạo tiến trình Python mới nên không giữ được `_emb_cache`.
- Cần cài đặt cả môi trường Node.js và Python trên máy chạy hệ thống.

## Phương án đã cân nhắc

- Gọi API mô hình ngôn ngữ lớn bên thứ ba từ Node.js: bị loại trong báo cáo mục tiêu và phạm vi do phát sinh phí theo lượt và gửi dữ liệu CV ra ngoài.
- Chỉ gọi HTTP `:8008` không có `cli.py`: dễ gãy luồng demo khi tiến trình nền Python chưa bật.
