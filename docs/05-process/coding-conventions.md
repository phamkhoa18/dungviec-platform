# Quy ước mã nguồn

> Mục đích: Ghi lại các quy tắc tổ chức thư mục, đặt tên và cấu hình linter đang áp dụng trong `web/` và `ai-service/`.
> Nguồn: `web/tsconfig.json`, `web/eslint.config.mjs`, `web/src/**`, `ai-service/**`.
> Rà soát lần cuối: 2026-12-29

## 1. Quy ước quan sát được trong kho mã

| Quy ước | Cách áp dụng trong code | Ví dụ thực tế |
|---|---|---|
| Đặt API theo miền nghiệp vụ | Mỗi nhóm điểm cuối nằm dưới `web/src/app/api/<miền>/route.ts`, không gộp một controller lớn | `app/api/applications/route.ts`, `app/api/interviews/[id]/ics/route.ts` |
| Tách trang và phần giao diện client | `page.tsx` giữ gọn cho SSR hoặc khung trang; phần tương tác tách sang `*-view.tsx` hoặc `web/src/components/` | `app/viec-lam/page.tsx` + `components/job/jobs-explorer.tsx` |
| Đặt tên TypeScript / React | Tệp dùng `kebab-case.ts(x)`; biến và hàm dùng `camelCase`; component và interface/type dùng `PascalCase`; hằng số dùng `UPPER_SNAKE_CASE` | `hr-queries.ts`, `computeJdHash`, `ApplicationRecord`, `HR_TRANSITIONS` |
| Trường dữ liệu DB & JSON | Giữ `snake_case` ở cả MongoDB và payload API để khớp trực tiếp với đầu ra JSON của Python `ai-service` | `candidate_id`, `match_score`, `cv_snapshot`, `jd_hash` |
| Đặt tên Python (`ai-service/`) | Tệp, hàm và biến dùng `snake_case`; lớp mô hình và Pydantic model dùng `PascalCase` | `parse_cv_file` (`cv_parser.py`), `BGEM3CVJDScorer` (`fit_scorer.py`) |
| Một nguồn cho ngưỡng điểm & trạng thái | Đọc ngưỡng điểm `70 / 50` từ `lib/ai-thresholds.ts` và kiểm tra chuyển trạng thái đơn qua `lib/recruitment/status.ts` | `normalizeStatus`, `canHrTransition`, `GOOD_THRESHOLD` |
| Kiểm tra quyền ở đầu Route Handler | Gọi `getSessionUser()`, `requireHr()`, `ownsJob()` hoặc `findOwnedApplication()` trước khi đọc/ghi dữ liệu nhạy cảm | `lib/db/server-auth.ts`, `lib/hr/hr-server.ts` |
| Đọc cấu hình từ biến môi trường | Chuỗi kết nối DB, khóa ký phiên, URL AI và tài khoản SMTP đọc qua `process.env` / `os.getenv`, không commit tệp `.env.local` | `mongo-client.ts`, `store.ts`, `mail-service.ts`, `ai-service/main.py` |

## 2. Cấu hình TypeScript (`web/tsconfig.json`)

- Bật `strict: true`, `noEmit: true`, `moduleResolution: "bundler"`, target `ES2017`.
- Bí danh đường dẫn `@/*` ánh xạ về `./src/*`.
- Lệnh kiểm tra toàn bộ dự án: `cd web && npx tsc --noEmit`.

## 3. Cấu hình ESLint (`web/eslint.config.mjs`) và Ruff (`ai-service/`)

- `web/eslint.config.mjs` dùng định dạng flat config (`defineConfig`), kế thừa `eslint-config-next/core-web-vitals` và `eslint-config-next/typescript`, bỏ qua `.next/**`, `out/**`, `build/**`, `next-env.d.ts`. Không dùng Prettier riêng trong `package.json`.
- `ai-service/` chưa có tệp `pyproject.toml` hay `ruff.toml` riêng; khi kiểm tra tĩnh chạy `ruff check ai-service` với bộ quy tắc mặc định của Ruff (hiện còn 358 cảnh báo kiểu/import, xem [`testing.md`](testing.md)).
