# Triển khai và vận hành

> Mục đích: Ghi lại cách đóng gói Docker, khởi tạo cơ sở dữ liệu, lưu trữ tệp, kiểm tra sức khỏe tiến trình và triển khai Production trên `https://dungviec.vincode.xyz`.
> Nguồn: `docker-compose.yml`, `web/Dockerfile`, `ai-service/Dockerfile`, `.github/workflows/ci-cd.yml`, `web/src/app/api/health/route.ts`, `ai-service/main.py`.
> Rà soát lần cuối: 2026-12-30

Hệ thống hỗ trợ hai chế độ vận hành: dựng trực tiếp bằng `docker compose` (hoặc hai tiến trình cục bộ khi phát triển) và triển khai tự động qua Pipeline GitHub Actions 6 chặng lên cụm container cô lập trên máy chủ Ubuntu 24.04 VPS kết nối qua Cloudflare Tunnel tại `https://dungviec.vincode.xyz` (chi tiết quy trình CI/CD và hoàn tác xem tại [`ci-cd-and-operations.md`](ci-cd-and-operations.md)).

## 1. Thành phần chạy

| Dịch vụ | Chạy cục bộ (Dev) | Chạy bằng Docker / Production | Cổng nội bộ | Phụ thuộc |
|---|---|---|---|---|
| MongoDB 7.0 | `mongod` / Atlas URI | Container `dungviec-mongo` (`mongo:7.0`) | `27017` | Lưu DB `dungviec_ai_recruitment` (`dungviec_mongo_data`) |
| Dịch vụ AI Python | `cd ai-service && python3 main.py` | Container `dungviec-ai` (`ghcr.io/phamkhoa18/dungviec-ai`) | `8008` | Checkpoint `bge_m3_hybrid_head.pt`, `tesseract` (`vie+eng`), volume `dungviec_hf_cache` (`BAAI/bge-m3`) |
| Ứng dụng Web Next.js | `cd web && npm run dev` | Container `dungviec-web` (`ghcr.io/phamkhoa18/dungviec-web`) | `3000` | Biến môi trường `.env` (`JWT_SECRET >= 16` ký tự), ổ đĩa `web/storage/` |
| Cloudflare Tunnel | Không cần ở môi trường cục bộ | Container `dungviec-cloudflared` (`cloudflare/cloudflared`) | Outbound TLS | Định tuyến `https://dungviec.vincode.xyz` về `http://dungviec-web:3000` |

Lệnh dựng nhanh toàn bộ hệ thống bằng Docker tại thư mục gốc:

```bash
docker compose up --build -d
curl -fsS http://127.0.0.1:3000/api/health
```

## 2. Khởi tạo dữ liệu và nâng cấp lược đồ

Có hai con đường nạp dữ liệu mẫu và tạo 28 chỉ mục:
- Chạy tường minh bằng script: `cd web && npm run db:migrate` (`web/scripts/migrate-json-to-mongodb.mjs`; trong kịch bản `deploy.sh` trên VPS lệnh này được gọi tự động ở chế độ an toàn không ghi đè dữ liệu hiện có).
- Tự nạp khi khởi chạy: ở lần gọi `readDb()` đầu tiên, nếu bảng `users` trống, `store.ts` tự tạo 28 chỉ mục qua `ensureIndexes()`, nạp `database/mongodb_collections.json` (hoặc sinh dữ liệu khởi tạo mặc định nếu thiếu tệp JSON) và nâng `_system.meta` lên `schema_version = 3`, `catalog_version = 6`.

Không chạy `migrate-json-to-mongodb.mjs --force` trên cơ sở dữ liệu Production vì cờ `--force` xóa toàn bộ bản ghi hiện tại.

## 3. Lưu trữ tệp bền vững

- `web/storage/cvs/`: lưu tệp `.pdf` và `.docx` tải lên (phục vụ có kiểm tra quyền qua `GET /api/files/cv/[id]`). Trên VPS được gắn bind-mount từ `/srv/apps/dungviec/storage/cvs/`.
- `web/storage/media/{avatar,company_logo,company_cover}/`: lưu tệp ảnh đã nén WebP (phục vụ qua `GET /api/files/media/[kind]/[filename]`).
- `/data/hf-cache` (`dungviec_hf_cache`): lưu bộ đệm mô hình nền `BAAI/bge-m3` tách rời khỏi vòng đời container để không phải tải lại khi nâng cấp hoặc hoàn tác phiên bản.

## 4. Điểm cuối kiểm tra sức khỏe (Health Check)

- Công khai & Giám sát tự động: `GET /api/health` (`web/src/app/api/health/route.ts` và `https://dungviec.vincode.xyz/api/health`) thực hiện `ping` tới MongoDB và gọi `GET /api/v1/health` của `ai-service`, trả mã `HTTP 200` (`status: "ok"`, `version`, độ trễ từng thành phần) hoặc `HTTP 503` (`status: "degraded"`) phục vụ Docker `HEALTHCHECK`, tự động hoàn tác trong `deploy.sh` và giám sát định kỳ tại `.github/workflows/uptime-monitor.yml`.
- Dịch vụ AI nội bộ: `GET http://127.0.0.1:8008/api/v1/health` và `GET /api/v1/model-info`.
- Thống kê quản trị HR: `GET /api/ai/status` (yêu cầu phiên đăng nhập vai trò `hr`; trả trạng thái AI kèm số lượng bản ghi của 11 bộ sưu tập MongoDB).
