# Kiến trúc hệ thống

> Mục đích: Mô tả cách phân tầng trong `web/` và `ai-service/`, luồng đi của một request và cơ chế gọi AI hai kênh.
> Nguồn: `web/package.json`, `web/src/app/**`, `web/src/lib/**`, `ai-service/main.py`, `ai-service/cli.py`.
> Rà soát lần cuối: 2026-12-29

## 1. Các tầng trong ứng dụng Web (`web/src/`)

| Tầng | Thư mục / Tệp | Vai trò |
|---|---|---|
| 1. Dựng trang & giao diện | `app/**/page.tsx`, `components/**`, `hooks/**` | Trang công khai (`/`, `/viec-lam`, `/cong-ty/[slug]`) và `/tai-khoan-demo` chạy React Server Components đọc DB trực tiếp; cổng Ứng viên và HR là Client Components gọi `/api/*` qua `@tanstack/react-query`. |
| 2. Điểm cuối HTTP | `app/api/**/route.ts` (33 tệp) | Tiếp nhận JSON hoặc `multipart/form-data`, tự gọi hàm kiểm tra phiên/vai trò ở đầu handler và trả JSON hoặc luồng tệp nhị phân. Không có `middleware.ts`. |
| 3. Nghiệp vụ & tệp | `lib/{auth,hr,profile,recruitment,files,jobs,services}/` | Kiểm tra quyền sở hữu (`hr-server.ts`), chuyển trạng thái (`recruitment/status.ts`), đầu vào tin/lịch (`job-input.ts`, `interviews.ts`), OTP (`password-reset.ts`), nén ảnh `sharp` (`image-optimizer.ts`) và gọi dịch vụ ngoài. |
| 4. Truy cập dữ liệu | `lib/db/{mongo-client,store,server-auth,ai-client,types}.ts`, `lib/hr/hr-queries.ts` | Kết nối MongoDB driver chính thức, quản lý 28 chỉ mục, kết hợp truy vấn chiếu trực tiếp (`hr-queries.ts`) với kho tài liệu `readDb`/`writeDb` (`store.ts`). |

## 2. Các mô-đun trong dịch vụ AI (`ai-service/`)

| Tầng | Tệp mã nguồn | Vai trò |
|---|---|---|
| 1. Cổng giao tiếp | `main.py`, `cli.py` | `main.py` mở 5 endpoint trên FastAPI/Uvicorn cổng `8008` (nếu thiếu gói `fastapi` thì rơi về `ThreadingHTTPServer`); `cli.py` đọc `{ action, payload }` từ `stdin` và gọi cùng bộ hàm `handle_*`. |
| 2. Đọc CV & OCR | `services/cv_parser.py`, `services/layout_engine.py` | Kiểm tra `QT-01`, tách dòng PDF có tọa độ bằng PyMuPDF, chạy OpenCV + `Tesseract`/`RapidOCR` cho trang thiếu chữ, dựng thứ tự đọc 1 - 2 cột và đọc `.docx`. |
| 3. Từ điển & chấm điểm | `services/entity_extractor.py`, `services/cv_structurer.py`, `services/fit_scorer.py` | Nạp `data/skills_taxonomy.json` (182 kỹ năng), đối sánh kỹ năng 3 lớp, chạy `BAAI/bge-m3` + 18 đặc trưng qua `bge_m3_hybrid_head.pt` và sinh nhận xét tiếng Việt. |

## 3. Đồ thị phụ thuộc giữa các mô-đun

```mermaid
flowchart TB
    subgraph Web["web/src (Next.js 16 :3000)"]
        SSR["Server Pages (/, /viec-lam, /cong-ty)"]
        UI["Client Views & Hooks (React Query)"]
        Routes["app/api/**/route.ts (33 files)"]
        Biz["lib/hr, lib/auth, lib/recruitment, lib/files, lib/services"]
        FastQ["lib/hr/hr-queries.ts (direct Mongo)"]
        Store["lib/db/store.ts (readDb / writeDb)"]
        AIClient["lib/db/ai-client.ts"]
    end

    subgraph AI["ai-service (Python :8008 / cli.py)"]
        Entry["main.py / cli.py"]
        Parser["cv_parser.py + layout_engine.py"]
        Scorer["fit_scorer.py + entity_extractor.py"]
    end

    Mongo[("MongoDB :27017\ndungviec_ai_recruitment")]
    Disk[("web/storage/\ncvs/ & media/")]

    SSR --> Store
    UI -->|HTTPS + cookie dv_token| Routes
    Routes --> Biz
    Biz --> FastQ --> Mongo
    Biz --> Store --> Mongo
    Biz --> Disk
    Biz --> AIClient
    AIClient -->|HTTP :8008 / spawnSync cli.py| Entry
    Entry --> Parser
    Entry --> Scorer
```

Các góc nhìn ngữ cảnh, phân nhóm API, lược đồ CSDL, trình tự nộp đơn và triển khai xem tại [`diagrams.md`](diagrams.md).

## 4. Luồng đi của một request điển hình

1. Trình duyệt gửi request kèm cookie `dv_token` vào một tệp `app/api/**/route.ts` (hoặc mở trang công khai SSR gọi thẳng `listPublicJobs()` trong `lib/jobs/public-jobs.ts`).
2. Route Handler gọi `getSessionUser()` (`lib/db/server-auth.ts:11`) hoặc `requireHr()` (`lib/hr/hr-server.ts:34`) để kiểm tra chữ ký HMAC và nạp tài khoản từ MongoDB.
3. Với các danh sách lớn của HR (`GET /api/applications`, chi tiết đơn, ghi chú, thống kê, bulk reject, tải CV), handler gọi thẳng các hàm trong `lib/hr/hr-queries.ts` để lọc, chiếu cột và phân trang ngay trên MongoDB.
4. Với các thao tác ghi đơn lẻ (đăng ký, tạo/sửa tin, nộp đơn, đặt lịch), handler sửa trên bản chụp `readDb()` và ghi xuống qua `writeDb()`, trong đó `enqueueWrite` (`store.ts:884`) xếp hàng tuần tự và phát lệnh `bulkWrite` (`replaceOne` / `deleteMany`) cho những tài liệu có thay đổi.
5. Khi cần đọc CV hoặc chấm điểm, `lib/db/ai-client.ts` gọi `fetch` tới `AI_SERVICE_URL` (timeout `30s`, riêng `model-info` `2,5s`). Nếu kết nối HTTP lỗi hoặc trả `5xx` (trừ lỗi đầu vào `4xx` / `"QT-01:"` ở `parse-cv`), `ai-client.ts` tự dò nhị phân Python (`AI_PYTHON_BIN` -> `../ai-service/.venv/bin/python` -> `/usr/bin/python3` -> Homebrew -> `python3`) và gọi `spawnSync` tới `ai-service/cli.py` (`timeout = 30s`, `maxBuffer = 20 MB`).
