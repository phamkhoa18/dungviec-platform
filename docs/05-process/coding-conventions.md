# Quy ước mã nguồn (Coding Convention)

> Mục đích: Quy định cấu trúc phân tầng, quy tắc đặt tên, kiểm soát quyền truy cập, biến môi trường, quản lý Git và cấu hình công cụ kiểm tra tĩnh áp dụng cho `web/` và `ai-service/`.
> Nguồn: `web/tsconfig.json`, `web/eslint.config.mjs`, `ai-service/pyproject.toml`, `web/src/**`, `ai-service/**`.
> Rà soát lần cuối: 2026-12-30

## 1. Kiến trúc phân tầng thư mục

<a id="cc-layering"></a>Hệ thống tách thành hai dịch vụ độc lập để ranh giới giao diện, nghiệp vụ web và xử lý AI không trộn lẫn:

| Tầng / Thư mục | Trách nhiệm chính | Quy tắc ranh giới |
|---|---|---|
| `web/src/app/` | Khai báo tuyến trang App Router (`page.tsx`, `layout.tsx`) và 33 tệp `app/api/**/route.ts` | `page.tsx` chỉ dựng khung SSR hoặc nạp dữ liệu ban đầu; không viết truy vấn MongoDB dài trực tiếp trong `route.ts` |
| `web/src/components/` & `*-view.tsx` | Thành phần giao diện phía client theo miền (`candidate/`, `hr/`, `job/`, `company/`, `shared/`, `ui/`) | Chỉ gọi API qua hooks hoặc `fetch`; không nhập trực tiếp mô-đun kết nối cơ sở dữ liệu hay hệ thống tệp |
| `web/src/hooks/` | Quản lý trạng thái bất đồng bộ và bộ nhớ đệm React Query (`use-hr-data.ts`) | Tập trung khóa truy vấn (`queryKey`) và chu kỳ làm mới dữ liệu (như chuông thông báo 30 giây) |
| `web/src/lib/` | Xử lý nghiệp vụ, xác thực, truy vấn MongoDB (`db/`, `hr/`, `recruitment/`, `profile/`, `files/`, `services/`) | Mọi quy tắc chuyển trạng thái đơn, kiểm tra quyền sở hữu và đọc/ghi đĩa phải đi qua tầng này |
| `ai-service/` | Cổng FastAPI (`main.py`), cầu nối dòng lệnh (`cli.py`), cấu hình (`config.py`) và các mô-đun `services/` | Chỉ xử lý đọc CV, OCR và chấm điểm BGE-M3; không kết nối trực tiếp vào MongoDB của ứng dụng web |

## 2. Quy tắc đặt tên và định dạng dữ liệu

| Mã | Phạm vi | Quy ước áp dụng | Ví dụ trong kho mã |
|---|---|---|---|
| <a id="cc-01"></a>`CC-01` | Tệp TypeScript & React | Tên tệp và thư mục dùng `kebab-case.ts` hoặc `kebab-case.tsx`; tuyến động của Next.js đặt trong ngoặc vuông `[id]`, `[slug]` | `web/src/lib/hr/hr-queries.ts`, `web/src/components/hr/applicant-detail.tsx` |
| <a id="cc-02"></a>`CC-02` | Biến, hàm, kiểu TypeScript | Biến và hàm dùng `camelCase`; React component, `interface` và `type` dùng `PascalCase`; hằng số dùng `UPPER_SNAKE_CASE` | `computeJdHash`, `ApplicationRecord`, `HR_TRANSITIONS`, `GOOD_THRESHOLD` |
| <a id="cc-03"></a>`CC-03` | Tệp, hàm, lớp Python | Tệp, hàm, phương thức và biến dùng `snake_case` theo PEP 8; lớp mô hình và lớp dữ liệu Pydantic dùng `PascalCase` | `parse_cv_file` (`cv_parser.py`), `BGEM3CVJDScorer` (`fit_scorer.py`), `ParseCVRequest` (`main.py`) |
| <a id="cc-04"></a>`CC-04` | Trường MongoDB & JSON API | Thống nhất dùng `snake_case` ở tài liệu MongoDB và JSON trao đổi giữa Next.js với dịch vụ Python để không phải ánh xạ hai lần | `candidate_id`, `match_score`, `predicted_label`, `cv_snapshot`, `jd_hash` |
| <a id="cc-05"></a>`CC-05` | Chú thích kiểu dữ liệu | Bật `strict: true` trên TypeScript và khai báo kiểu tham số, kiểu trả về cho các hàm Python (`list[...]`, `dict[...]`, `Optional[...]`) | `web/tsconfig.json`, `ai-service/pyproject.toml` |

## 3. Quy tắc an toàn, cấu hình và xử lý lỗi

| Mã | Nhóm quy tắc | Nội dung bắt buộc | Vị trí thực thi mẫu |
|---|---|---|---|
| <a id="cc-06"></a>`CC-06` | Kiểm tra quyền đầu tuyến API | Không dùng biến toàn cục lưu phiên; mỗi `route.ts` tự gọi `getSessionUser()`, `requireHr()`, `ownsJob()` hoặc `findOwnedApplication()` trước khi truy xuất dữ liệu | `web/src/lib/db/server-auth.ts`, `web/src/lib/hr/hr-server.ts` |
| <a id="cc-07"></a>`CC-07` | Một nguồn cho ngưỡng & trạng thái | Đọc ngưỡng phân loại AI (`70 / 50`) từ `ai-thresholds.ts` và kiểm tra luồng chuyển trạng thái đơn qua `recruitment/status.ts`, không viết số cứng rải rác | `web/src/lib/ai-thresholds.ts`, `web/src/lib/recruitment/status.ts` |
| <a id="cc-08"></a>`CC-08` | Lọc dữ liệu nhạy cảm theo vai trò | Mọi phản hồi trả về cho `candidate` phải đi qua hàm chiếu ẩn điểm AI, sao, thẻ, ghi chú nội bộ và phiếu chấm phỏng vấn; tệp CV lưu trong `web/storage/` ngoài `public/` | `web/src/lib/hr/hr-queries.ts`, `web/src/app/api/files/cv/[id]/route.ts` |
| <a id="cc-09"></a>`CC-09` | Tách cấu hình & khóa bí mật | Đọc kết nối DB, khóa ký phiên, URL AI và SMTP qua `process.env` / `os.environ`; chỉ lưu tệp mẫu `.env.example` và chặn toàn bộ `.env*` trong `.gitignore` | `web/.env.example`, `.gitignore`, `web/src/lib/db/store.ts` |
| <a id="cc-10"></a>`CC-10` | Bắt lỗi có phân loại | Kiểm tra đầu vào trả `HTTP 400/409/422`; thu hẹp kiểu ngoại lệ Python (`ValueError`, `ImportError`, `OSError`) và chỉ bắt ngoại lệ tổng quát ở ranh giới trả lỗi `HTTP 500` hoặc nhánh dự phòng OCR/mô hình | `ai-service/main.py`, `ai-service/services/layout_engine.py` |

## 4. Quy ước quản lý mã nguồn Git

<a id="cc-git"></a>Đề tài do một sinh viên thực hiện nên làm việc trực tiếp trên nhánh `main` và kiểm tra tĩnh trước mỗi lần đưa mã lên kho chung:
- Thông điệp commit tuân theo định dạng Conventional Commits `<loại>(<phạm-vi>): <mô-tả>` với các nhóm: `feat`, `fix`, `perf`, `refactor`, `docs`, `chore`, `style`, `assets`.
- Không đưa lên Git các tệp dữ liệu người dùng chạy thật (`database/mongodb_collections.json`), tệp CV tải lên ngoài 4 tệp mẫu, tệp trọng số lớn trên 100 MB (chỉ giữ `bge_m3_hybrid_head.pt` 8,4 MB) và các thư mục báo cáo nháp cục bộ.

## 5. Cấu hình công cụ kiểm tra tự động

<a id="cc-tools"></a>Các quy ước trên được kiểm soát bằng ba tệp cấu hình trong kho mã:
1. `web/tsconfig.json`: bật `strict: true`, `noEmit: true`, `moduleResolution: "bundler"`, bí danh `@/* -> ./src/*`. Kiểm tra bằng `cd web && npx tsc --noEmit`.
2. `web/eslint.config.mjs`: cấu hình phẳng (`defineConfig`) kế thừa `eslint-config-next/core-web-vitals` và `eslint-config-next/typescript`. Kiểm tra bằng `cd web && npm run lint`.
3. `ai-service/pyproject.toml`: đặt `target-version = "py39"`, `line-length = 120`, giữ toàn bộ bộ quy tắc mặc định của Ruff (chỉ tắt `UP007`, `UP045` để giữ `Optional`/`Union` tương thích Pydantic v2 trên Python 3.9). Kiểm tra bằng `ruff check ai-service`.
