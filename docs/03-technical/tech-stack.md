# Ngăn xếp công nghệ

> Mục đích: Liệt kê ngôn ngữ, framework và thư viện kèm phiên bản khai báo trong kho mã và tình trạng sử dụng thực tế.
> Nguồn: `web/package.json`, `ai-service/requirements.txt`.
> Rà soát lần cuối: 2026-12-29

## 1. Ứng dụng Web (`web/package.json`)

| Nhóm | Thư viện | Phiên bản | Ghi chú sử dụng |
|---|---|---|---|
| Framework & UI core | `next`, `react`, `react-dom` | `16.4.2`, `19.3.0` | App Router, Turbopack (`@tailwindcss/turbopack ^4`), Server & Client Components |
| Ngôn ngữ | `typescript` | `^5` | `strict: true` trong `web/tsconfig.json` |
| CSS & Component | `tailwindcss`, `shadcn`, `radix-ui`, `lucide-react`, `cmdk`, `sonner`, `vaul`, `next-themes` | `^4`, `^4.22.1`, `^1.8.1`, `^1.61.0`, `^1.1.1`, `^2.0.8` | Thiết kế giao diện, hộp lệnh `Ctrl/Cmd+K`, ngăn kéo di động và toast |
| Dữ liệu client & tệp | `@tanstack/react-query`, `react-dropzone`, `date-fns` | `^5.104.5`, `^20.1.4`, `^4.4.0` | Cache truy vấn client, đồng bộ thông báo 30s và kéo thả CV/ảnh |
| CSDL & gửi thư | `mongodb`, `nodemailer` | `^7.9.1`, `^10.6.1` | Driver MongoDB chính thức và gửi email SMTP |
| Xử lý ảnh server | `sharp` | Nạp động (`import("sharp")`) | Gọi trong `web/src/lib/files/image-optimizer.ts` (xoay EXIF, cắt ảnh, nén WebP; nếu môi trường thiếu `sharp` thì rơi về lưu tệp gốc `<= 2 MB`) |
| Kiểm tra mã | `eslint`, `eslint-config-next` | `^9`, `16.4.2` | Cấu hình tại `web/eslint.config.mjs` |

Ghi chú: `zod` (`^4.6.7`), `react-hook-form` (`^7.90.0`) và `@hookform/resolvers` (`^6.0.0`) có khai báo trong `web/package.json` nhưng các biểu mẫu và Route Handler hiện kiểm tra đầu vào bằng mã TypeScript viết tay (`job-input.ts`, `interviews.ts`, `media-storage.ts`).

## 2. Dịch vụ AI (`ai-service/requirements.txt`)

| Nhóm | Thư viện | Phiên bản | Ghi chú sử dụng |
|---|---|---|---|
| Máy chủ HTTP | `fastapi`, `uvicorn`, `pydantic`, `python-multipart` | `>=0.110.0`, `>=0.28.0`, `>=2.6.0`, `>=0.0.9` | Phục vụ 5 endpoint tại `:8008` (`main.py` có dự phòng `ThreadingHTTPServer` của thư viện chuẩn) |
| Đọc tài liệu | `PyMuPDF` (`fitz`), `python-docx` | `>=1.24.0`, `>=1.1.0` | Tách dòng PDF có tọa độ và đọc tệp Word `.docx` |
| Tiền xử lý & OCR | `opencv-python`, `rapidocr-onnxruntime` (+ `tesseract` hệ thống) | `>=4.9.0`, `>=1.3.0` | Chuyển ảnh xám, `CLAHE`, chạy Tesseract `vie+eng` và dự phòng `RapidOCR` |
| Mô hình học sâu | `torch`, `transformers`, `numpy`, `sentencepiece` | `>=2.2.0`, `>=4.38.0`, `>=1.26.0`, `>=0.2.0` | Nạp `BAAI/bge-m3` qua `AutoTokenizer`/`AutoModel` và chạy đầu mạng `_BGEM3HybridHead` |

Ghi chú: `pdfplumber`, `pypdf`, `FlagEmbedding` và `scikit-learn` có liệt kê trong `requirements.txt` từ giai đoạn thử nghiệm notebook nhưng không được `import` trong các tệp runtime của `ai-service/`.

## 3. Hạ tầng dữ liệu và công cụ kiểm định

| Hạng mục | Công cụ | Ghi chú |
|---|---|---|
| Cơ sở dữ liệu | MongoDB (`dungviec_ai_recruitment`) | 11 bộ sưu tập nghiệp vụ + `_system`, khởi tạo từ `database/mongodb_collections.json` |
| Đặc tả lược đồ & API | DBML (`dbdiagram.io`), OpenAPI `3.0.3`, `draw.io` | Lưu tại `docs/03-technical/{schema.dbml,openapi-web.yaml,openapi-ai.yaml,drawio/dungviec.drawio}` |
| Quét tĩnh & bảo mật | `ESLint 9.39.5`, `Ruff 0.17.8`, `Gitleaks 8.30.1` | Nhật ký lưu tại `docs/05-process/evidence/` |
