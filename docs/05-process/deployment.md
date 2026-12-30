# Triển khai và vận hành

> Mục đích: Ghi lại cách đóng gói, khởi tạo cơ sở dữ liệu, lưu trữ tệp và kiểm tra sức khỏe tiến trình theo đúng cấu hình đang có trong kho mã.
> Nguồn: `web/package.json`, `web/scripts/migrate-json-to-mongodb.mjs`, `web/src/lib/db/{mongo-client,store}.ts`, `ai-service/main.py`.
> Rà soát lần cuối: 2026-12-29

Kho mã hiện không có `Dockerfile`, `docker-compose.yml` hay pipeline CI/CD tự động đẩy lên máy chủ. Hệ thống chạy dưới dạng hai tiến trình hệ điều hành kết nối tới MongoDB.

## 1. Thành phần chạy

| Tiến trình | Lệnh khởi chạy | Cổng mặc định | Phụ thuộc |
|---|---|---|---|
| MongoDB | `mongod` / `brew services start mongodb-community` (hoặc Atlas URI) | `127.0.0.1:27017` | Lưu DB `dungviec_ai_recruitment` |
| Dịch vụ AI Python | `cd ai-service && python3 main.py` | `127.0.0.1:8008` | Tệp `models/best_cvjd_model/bge_m3_hybrid_head.pt`, tùy chọn `tesseract` (`vie+eng`) và cache Hugging Face `BAAI/bge-m3` (~2,27 GB) |
| Ứng dụng Web Next.js | Dev: `cd web && npm run dev` ; Prod: `cd web && npm run build && npm run start` | `0.0.0.0:3000` | Biến môi trường trong `web/.env.local` (`JWT_SECRET >= 16` ký tự khi chạy `npm run start`), thư mục ghi `web/storage/` |

Nếu tiến trình Python cổng `8008` không bật, ứng dụng web tự gọi `ai-service/cli.py` theo từng yêu cầu đọc CV hoặc chấm điểm.

## 2. Khởi tạo dữ liệu và nâng cấp lược đồ

Có hai con đường nạp dữ liệu mẫu và tạo 28 chỉ mục:
- Chạy tường minh bằng script: `cd web && npm run db:migrate` (`web/scripts/migrate-json-to-mongodb.mjs`; thêm cờ `--force` sẽ xóa sạch các bộ sưu tập hiện tại để nạp lại từ `database/mongodb_collections.json`).
- Tự nạp khi khởi chạy: ở lần gọi `readDb()` đầu tiên, nếu bảng `users` trống, `store.ts:865-929` tự tạo chỉ mục qua `ensureIndexes()`, nạp `database/mongodb_collections.json` (hoặc sinh 6 tài khoản gốc từ `buildInitialDatabase()` nếu thiếu tệp JSON) và chạy `migrateDbInMemory()` nâng `_system.meta` lên `schema_version = 3`, `catalog_version = 6`.

Không chạy `migrate-json-to-mongodb.mjs --force` trên cơ sở dữ liệu đã có dữ liệu thật vì cờ `--force` xóa toàn bộ bản ghi cũ.

## 3. Lưu trữ tệp trên đĩa cục bộ

- `web/storage/cvs/`: lưu tệp `.pdf` và `.docx` tải lên (phục vụ qua `GET /api/files/cv/[id]`).
- `web/storage/media/{avatar,company_logo,company_cover}/`: lưu tệp ảnh đã nén WebP (phục vụ qua `GET /api/files/media/[kind]/[filename]`).
- Cả hai thư mục được tự động tạo bằng `fs.mkdir(..., { recursive: true })` khi có tệp đầu tiên và nằm trong `.gitignore`.

## 4. Điểm cuối kiểm tra sức khỏe

- Dịch vụ AI: `GET http://127.0.0.1:8008/api/v1/health` (kiểm tra tiến trình, thiết bị `cuda`/`mps`/`cpu` và cờ `loaded_pytorch_checkpoint`) và `GET /api/v1/model-info`.
- Ứng dụng Web: `GET http://localhost:3000/api/ai/status` (yêu cầu cookie đăng nhập tài khoản vai trò `hr`; trả trạng thái nối sang dịch vụ AI và số bản ghi của 11 bộ sưu tập MongoDB).
