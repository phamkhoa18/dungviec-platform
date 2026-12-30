# Tham chiếu cấu hình

> Mục đích: Liệt kê toàn bộ biến môi trường của `web/` và `ai-service/`, giá trị mặc định trong mã nguồn và hành vi khi không khai báo.
> Nguồn: `web/.env.example`, `web/src/lib/db/{mongo-client,store,ai-client}.ts`, `web/src/lib/services/mail-service.ts`, `ai-service/{main,config}.py`, `ai-service/services/layout_engine.py`.
> Rà soát lần cuối: 2026-12-29

Các tệp `.env`, `.env.local`, `.env.production` nằm trong `.gitignore` và không được sao chép giá trị vào đây.

## 1. Ứng dụng Web (`web/`)

| Biến môi trường | Mục đích | Bắt buộc? | Giá trị mặc định / Hành vi khi để trống |
|---|---|---|---|
| `JWT_SECRET` | Khóa HMAC-SHA256 ký cookie `dv_token` và băm `otp_hash` / `reset_token_hash` (`store.ts:47-62`) | Bắt buộc ở `production` (`>= 16` ký tự) | Ở `production`: ném lỗi dừng tiến trình nếu thiếu hoặc `< 16` ký tự. Ở `development`: tự sinh 32 byte ngẫu nhiên theo tiến trình và in cảnh báo (phiên đăng nhập sẽ hết hiệu lực khi khởi động lại dev server). |
| `MONGODB_URI` | Chuỗi kết nối MongoDB (`mongo-client.ts:10`) | Tùy chọn khi chạy MongoDB local | `mongodb://127.0.0.1:27017` (`maxPoolSize: 20`, `serverSelectionTimeoutMS: 6000`). |
| `MONGODB_DB_NAME` | Tên cơ sở dữ liệu MongoDB (`mongo-client.ts:11`) | Tùy chọn | `dungviec_ai_recruitment`. |
| `AI_SERVICE_URL` | Địa chỉ HTTP của dịch vụ AI Python (`ai-client.ts:11`) | Tùy chọn | `http://127.0.0.1:8008` (nếu không kết nối được sẽ tự rơi sang `spawnSync` `ai-service/cli.py`). |
| `AI_PYTHON_BIN` | Đường dẫn nhị phân Python khi gọi `cli.py` (`ai-client.ts:13-29`) | Tùy chọn | Tự dò theo thứ tự: `../ai-service/.venv/bin/python` -> `/usr/bin/python3` -> Homebrew Python -> `python3`. |
| `SMTP_HOST` | Máy chủ SMTP (`mail-service.ts`) | Tùy chọn | `smtp.gmail.com`. |
| `SMTP_PORT` | Cổng SMTP | Tùy chọn | `465`. |
| `SMTP_SECURE` | Bật TLS trực tiếp cho SMTP | Tùy chọn | `true` nếu cổng là `465`, ngược lại theo giá trị chuỗi `"true"`/`"false"`. |
| `SMTP_USER` | Tài khoản đăng nhập SMTP | Bắt buộc nếu gửi OTP / email từ chối thật | `""` (bỏ trống thì chức năng gửi OTP trả `HTTP 502`). |
| `SMTP_PASS` | Mật khẩu ứng dụng (App Password) SMTP | Bắt buộc nếu gửi email thật | `""` (mã nguồn tự cắt khoảng trắng giữa các nhóm ký tự). |
| `SMTP_FROM` | Địa chỉ người gửi hiển thị trong thư | Tùy chọn | `"Đúng Việc" <${SMTP_USER}>`. |

## 2. Dịch vụ AI (`ai-service/`)

| Biến môi trường | Mục đích | Bắt buộc? | Giá trị mặc định / Hành vi khi để trống |
|---|---|---|---|
| `AI_SERVICE_HOST` | Địa chỉ lắng nghe của `ai-service/main.py` (`:282`) | Tùy chọn | `127.0.0.1`. |
| `AI_SERVICE_PORT` | Cổng lắng nghe của `ai-service/main.py` (`:283`) | Tùy chọn | `8008`. |
| `TESSDATA_PREFIX` | Thư mục chứa dữ liệu ngôn ngữ `vie.traineddata` và `eng.traineddata` (`layout_engine.py:450-463`) | Tùy chọn | Tự kiểm tra thư mục Homebrew (`/opt/homebrew/share/tessdata` hoặc `/usr/local/share/tessdata`) nếu chưa đặt; thiếu Tesseract sẽ chuyển sang `RapidOCR`. |
