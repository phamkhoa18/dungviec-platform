# Bản đồ mã nguồn

> Mục đích: Chỉ rõ trách nhiệm của từng thư mục trong kho mã và nơi cần mở khi muốn sửa một chức năng.
> Nguồn: `web/src/**`, `web/scripts/**`, `ai-service/**`, `database/*`.
> Rà soát lần cuối: 2026-12-29

## 1. Ứng dụng Web (`web/`)

| Đường dẫn | Trách nhiệm |
|---|---|
| `src/app/page.tsx`, `viec-lam/`, `cong-ty/[slug]/` | Các trang tra cứu việc làm và công ty công khai (Server Components). |
| `src/app/dang-nhap/`, `dang-ky/`, `quen-mat-khau/`, `tai-khoan-demo/` | Các trang xác thực, khôi phục mật khẩu OTP và danh bạ tài khoản kiểm thử. |
| `src/app/ung-vien/` | Trang tài khoản ứng viên 4 tab (`tai-khoan/page.tsx`) và tuyến chuyển hướng `don-ung-tuyen/`. |
| `src/app/nha-tuyen-dung/` | `layout.tsx` (`HrGuard` + `HrShell`) và 5 trang quản trị HR (`tong-quan`, `tin-tuyen-dung`, `ung-vien`, `lich-phong-van`, `cong-ty`) kèm tệp `*-view.tsx`. |
| `src/app/api/` | 33 tệp `route.ts` chia làm 12 nhóm thư mục (`auth`, `companies`, `media`, `files`, `lookup`, `locations`, `jobs`, `candidate-profile`, `cv-profiles`, `applications`, `interviews`, `notifications`, `hr`, `ai`). |
| `src/components/auth/` | `auth-form.tsx`, `tax-lookup-field.tsx`, `forgot-password-form.tsx`, `demo-accounts-client.tsx`. |
| `src/components/candidate/` | `candidate-account-client.tsx` và thư mục con `profile/candidate-profile-tab.tsx`. |
| `src/components/hr/` | `hr-guard.tsx`, `hr-shell.tsx`, `hr-quick-search.tsx`, `job-form-dialog.tsx`, `applicant-detail.tsx`, `compare-dialog.tsx`, `cv-preview-dialog.tsx`, `bulk-reject-dialog.tsx`, `interview-dialog.tsx`. |
| `src/components/job/`, `home/`, `layout/`, `shared/`, `ui/` | Bộ lọc việc làm `jobs-explorer.tsx`, `apply-dialog.tsx`, `site-header.tsx`, `location-picker.tsx`, `notification-bell.tsx`, `image-upload-field.tsx` và các primitive `shadcn/ui`. |
| `src/hooks/` | `use-auth.tsx`, `use-provinces.ts`, `use-tax-lookup.ts`, `hr/use-hr-data.ts`. |
| `src/lib/db/` | `mongo-client.ts` (kết nối + 28 chỉ mục), `store.ts` (token, hash, seed, migration, `readDb`/`writeDb`), `server-auth.ts`, `ai-client.ts`, `types.ts`. |
| `src/lib/hr/` | `hr-server.ts` (`requireHr`, `ownsJob`, `applyStatusChange`, `buildCvSnapshot`, `upsertAiEvaluation`), `hr-queries.ts` (truy vấn MongoDB trực tiếp), `job-input.ts`, `interviews.ts`. |
| `src/lib/auth/`, `profile/`, `recruitment/`, `jobs/` | `password-reset.ts` (OTP), `profile-server.ts`, `cv-record.ts`, `status.ts` (7 trạng thái đơn), `public-jobs.ts`, `static-catalog.ts`. |
| `src/lib/files/` | `cv-storage.ts`, `media-specs.ts`, `media-storage.ts`, `image-optimizer.ts` (`sharp` WebP). |
| `src/lib/services/` | `http-client.ts`, `ttl-cache.ts`, `tax-lookup.ts` (VietQR), `location-service.ts`, `provinces-fallback.ts`, `mail-service.ts` (SMTP). |
| `src/lib/ai-thresholds.ts`, `data.ts` | Ngưỡng điểm `70 / 50` và 14 danh mục ngành nghề tĩnh. |
| `web/scripts/migrate-json-to-mongodb.mjs` | Lệnh `npm run db:migrate` nạp `database/mongodb_collections.json` và tạo chỉ mục. |
| `storage/` | Thư mục runtime ngoài `public/` chứa `cvs/` và `media/` (git-ignored). |

## 2. Dịch vụ AI (`ai-service/`) và gốc kho mã

| Đường dẫn | Trách nhiệm |
|---|---|
| `ai-service/main.py`, `cli.py`, `config.py` | Máy chủ HTTP 5 endpoint (`:8008`), cầu nối `stdin/stdout` JSON và hằng số mô hình (`1024 + 1024` tokens, giới hạn 5 MB). |
| `ai-service/services/cv_parser.py` | Kiểm tra `QT-01` và điều phối đọc tệp PDF / DOCX. |
| `ai-service/services/layout_engine.py` | Tách dòng PyMuPDF, kiểm tra chất lượng chữ từng trang, OpenCV + `Tesseract`/`RapidOCR`, ghép cột `_find_column_split` và đọc `.docx`. |
| `ai-service/services/entity_extractor.py`, `cv_structurer.py` | Trích xuất kỹ năng từ `SkillTaxonomy` và tính số năm kinh nghiệm (phần tách mục `structure_cv` không gắn vào luồng live). |
| `ai-service/services/fit_scorer.py` | `BGEM3CVJDScorer`, đối sánh kỹ năng 3 lớp, `_BGEM3HybridHead`, hòa trộn `22%/78%` và sinh đoạn giải thích tiếng Việt. |
| `ai-service/data/` | `skills_taxonomy.json` (182 kỹ năng, 706 bí danh) và `vn_locations.json`. |
| `ai-service/models/best_cvjd_model/` | `bge_m3_hybrid_head.pt` (`8,39 MB`), `config.json`, `benchmark_comparison.csv`. |
| `database/mongodb_collections.json` | Dữ liệu seed (219 users, 17 companies, 23 jobs, 202 CVs, 201 applications). Hai tệp `schema_*_baocao2.*` chỉ là phác thảo cũ, không chạy. |
| `dataset_200_cv_pdfs/` | 200 tệp CV PDF thực tế thuộc 10 nhóm ngành (gồm 15 tệp ảnh scan). |
| `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb` | Sổ tay huấn luyện mô hình và kiểm toán chống rò rỉ dữ liệu trên Google Colab. |

## 3. Sửa chức năng X ở đâu

| Tác vụ cần sửa | Tệp cần mở |
|---|---|
| Đổi ngưỡng điểm `Good Fit` / `Potential Fit` | Sửa đồng thời `web/src/lib/ai-thresholds.ts` và `ai-service/services/fit_scorer.py:955-960`. |
| Thêm hoặc bớt bước chuyển trạng thái đơn | `web/src/lib/recruitment/status.ts` (`HR_TRANSITIONS`, `CANDIDATE_CAN_WITHDRAW`) và partial index ở `web/src/lib/db/mongo-client.ts:107-125`. |
| Thêm bí danh kỹ năng mới cho AI | `ai-service/data/skills_taxonomy.json` và bảng đồng nghĩa `REQUIRED_SKILL_SYNONYMS` trong `ai-service/services/fit_scorer.py:202-225`. |
| Đổi điều kiện kiểm tra khi đăng tin tuyển dụng | `web/src/lib/hr/job-input.ts` (server) và `web/src/components/hr/job-form-dialog.tsx` (client). |
| Đổi cột xuất tệp CSV ứng viên | `web/src/app/api/applications/export/route.ts`. |
| Đổi các trường bị ẩn khỏi ứng viên | `web/src/lib/hr/hr-queries.ts:518-541` và `web/src/app/api/interviews/route.ts`. |
