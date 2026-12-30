# Đúng Việc

Hệ thống hỗ trợ tuyển dụng, đọc tệp CV và chấm điểm độ phù hợp CV - JD song ngữ Việt - Anh (Tiểu luận / Khóa luận tốt nghiệp CNPM, mã đề tài `391`, SV: Phạm Đăng Khoa - `24810114`, GVHD: ThS. Đoàn Văn Thanh Phong).

- `web/`: ứng dụng Next.js 16 App Router (TypeScript, React 19, MongoDB driver) gồm 15 trang giao diện và 33 tệp Route Handler (`/api/*`).
- `ai-service/`: dịch vụ Python (FastAPI cổng `8008` và cổng dòng lệnh `cli.py`) đọc PDF 1 - 2 cột, chạy OCR Việt - Anh, đọc `.docx` và chấm điểm bằng `BAAI/bge-m3` kết hợp đầu mạng `bge_m3_hybrid_head.pt`.
- `database/` và `dataset_200_cv_pdfs/`: dữ liệu khởi tạo MongoDB (`mongodb_collections.json`) và 200 tệp CV PDF thực tế thuộc 10 nhóm ngành (có 15 tệp scan).

> Hồ sơ phân tích nghiệp vụ, đặc tả yêu cầu (SRS), thiết kế kỹ thuật (SDD), ADR và nhật ký kiểm tra nằm trong [`docs/README.md`](docs/README.md).

## Yêu cầu môi trường

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| Node.js | `>= 20` | Chạy `web/` và script nạp dữ liệu |
| MongoDB | `6.0+` | Mặc định `mongodb://127.0.0.1:27017`, DB `dungviec_ai_recruitment` |
| Python | `3.9+` | Khuyến nghị tạo `.venv` cho `ai-service/` |
| Tesseract OCR | `5.x` (tùy chọn) | Cần gói `vie` và `eng` cho PDF scan; nếu máy chưa cài, `ai-service` tự chuyển sang `RapidOCR` |

## Chạy dịch vụ AI (`ai-service/`)

```bash
cd ai-service
python3 -m venv ../.venv
source ../.venv/bin/activate
pip install -r requirements.txt
python3 main.py                # http://127.0.0.1:8008
```

Kiểm tra tiến trình AI: `curl http://127.0.0.1:8008/api/v1/health`.

Nếu chưa bật `main.py`, `web` tự gọi dự phòng sang `ai-service/cli.py` qua `stdin/stdout` JSON (`web/src/lib/db/ai-client.ts`).

## Chạy ứng dụng Web (`web/`)

Không commit tệp `.env.local` chứa khóa thật. Sao chép từ `.env.example` và điền `JWT_SECRET` (tối thiểu 16 ký tự khi chạy production):

```bash
cd web
cp .env.example .env.local
npm install
npm run db:migrate             # tạo 28 chỉ mục và nạp dữ liệu mẫu vào MongoDB
npm run dev                    # http://localhost:3000
```

Nếu chưa chạy `npm run db:migrate`, ở lần đọc đầu tiên `store.ts` vẫn tự tạo chỉ mục và nạp `database/mongodb_collections.json` khi bảng `users` đang trống.

## Cấu hình tùy chọn

Danh sách đầy đủ các biến môi trường nằm ở [`docs/03-technical/configuration.md`](docs/03-technical/configuration.md).

| Biến | Mục đích |
|---|---|
| `JWT_SECRET` | Khóa HMAC-SHA256 ký cookie `dv_token` và băm OTP (bắt buộc ở production) |
| `MONGODB_URI` / `MONGODB_DB_NAME` | Chuỗi kết nối và tên DB MongoDB |
| `AI_SERVICE_URL` / `AI_PYTHON_BIN` | Địa chỉ HTTP của `ai-service` (`:8008`) và đường dẫn Python cho `cli.py` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Máy chủ SMTP gửi mã OTP quên mật khẩu và thư từ chối hàng loạt |

## Tài khoản dùng thử

Mở `http://localhost:3000/tai-khoan-demo` để tra cứu 17 tài khoản HR và 202 tài khoản ứng viên có sẵn trong dữ liệu mẫu. Mật khẩu chung của `216/219` tài khoản mẫu là `123456` (ví dụ HR: `hr@fptsoftware.com`, `hr@momo.vn`; ứng viên: `minhkhoa.ai2026@gmail.com`, `hung.le.mkt@gmail.com`).

## Kiểm tra mã nguồn

```bash
cd web
npx tsc --noEmit               # kiểm tra kiểu TypeScript
npm run lint                   # ESLint
npm run build                  # kiểm tra build production
```

Kết quả chạy ESLint, Ruff, Gitleaks và đo độ trễ API được lưu tại [`docs/05-process/testing.md`](docs/05-process/testing.md).
