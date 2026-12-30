# Chỉ mục tài liệu

> Mục đích: Mục lục tra cứu tài liệu nghiệp vụ, sản phẩm, thiết kế kỹ thuật và quy trình của dự án Đúng Việc.
> Nguồn: Đối chiếu trực tiếp từ `web/`, `ai-service/`, `database/mongodb_collections.json` và `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`.
> Rà soát lần cuối: 2026-12-30

## Đọc theo thứ tự

Khi mới tiếp cận kho mã, nên đọc theo thứ tự sau:
1. [`03-technical/codebase-map.md`](03-technical/codebase-map.md): vị trí các mô-đun trong `web/` và `ai-service/`.
2. [`01-business/business-rules.md`](01-business/business-rules.md): các ràng buộc, máy trạng thái và giới hạn mà mã nguồn đang kiểm tra.
3. [`03-technical/architecture.md`](03-technical/architecture.md) và [`03-technical/ai-pipeline.md`](03-technical/ai-pipeline.md): luồng xử lý từ Next.js sang MongoDB và dịch vụ AI Python.
4. [`00-overview/open-questions.md`](00-overview/open-questions.md): các hạn chế kỹ thuật và điểm lệch đã ghi nhận khi rà soát mã nguồn.

## 00-overview

| Tệp | Mô tả |
|---|---|
| [vision.md](00-overview/vision.md) | Bài toán, phạm vi, 8 mục tiêu và bộ metric cam kết của đề tài `391`. |
| [stakeholders.md](00-overview/stakeholders.md) | Sinh viên thực hiện, giảng viên hướng dẫn và hai nhóm người dùng. |
| [glossary.md](00-overview/glossary.md) | Thuật ngữ nghiệp vụ và kỹ thuật ánh xạ tới vị trí mã nguồn. |
| [open-questions.md](00-overview/open-questions.md) | Các điểm đã chốt sau kiểm toán bảo mật và các hạn chế còn mở trong mã nguồn. |

## 01-business

| Tệp | Mô tả |
|---|---|
| [requirements.md](01-business/requirements.md) | Các chức năng hệ thống hiện cung cấp theo từng vai trò, phần không hỗ trợ và 15 NFR định lượng kèm `file:line`. |
| [requirements-spec.md](01-business/requirements-spec.md) | Đặc tả 50 yêu cầu chức năng `FR-01..50` theo thang MoSCoW, quy trình nghiệp vụ 3 làn và bảng truy vết `FR -> UC -> AC -> code`. |
| [use-cases.md](01-business/use-cases.md) | Đặc tả 10 nhóm Use Case (`UC-01` đến `UC-10`) với tiêu chí chấp nhận `AC-nn.n` gắn mã nguồn. |
| [business-rules.md](01-business/business-rules.md) | Toàn bộ quy tắc kiểm tra dữ liệu, chuyển trạng thái, khóa tin và chấm điểm AI kèm `file:line`. |
| [roles-permissions.md](01-business/roles-permissions.md) | Mô hình vai trò (`candidate`, `hr`, `admin` dự phòng) và cách kiểm tra quyền ở từng nhóm API. |
| [market-research.md](01-business/market-research.md) | Đối chiếu hệ thống với TopCV, ITviec, VietnamWorks và nhóm giải pháp lọc từ khóa / LLM đám mây. |

## 02-product

| Tệp | Mô tả |
|---|---|
| [features.md](02-product/features.md) | Danh mục tính năng đã cài đặt ở cổng Công khai, cổng Ứng viên, cổng HR và dịch vụ AI. |
| [roadmap.md](02-product/roadmap.md) | Các hạng mục đã hoàn thành, 3 điều chỉnh so với báo cáo phạm vi đầu kỳ và hướng mở rộng. |
| [ui-ux-notes.md](02-product/ui-ux-notes.md) | Cây 15 tuyến trang App Router, cơ chế guard phía client và các hộp thoại dùng chung. |

## 03-technical

| Tệp | Mô tả |
|---|---|
| [architecture.md](03-technical/architecture.md) | Phân tầng Next.js + Python AI, luồng đi của request và cơ chế gọi HTTP `:8008` kèm dự phòng `cli.py`. |
| [codebase-map.md](03-technical/codebase-map.md) | Trách nhiệm từng thư mục và chỉ dẫn nơi cần sửa theo tác vụ. |
| [api-spec.md](03-technical/api-spec.md) | Toàn bộ 33 tệp `route.ts` (50 phương thức HTTP) và 5 endpoint AI; đi kèm [`openapi-web.yaml`](03-technical/openapi-web.yaml) và [`openapi-ai.yaml`](03-technical/openapi-ai.yaml). |
| [database-schema.md](03-technical/database-schema.md) | 11 bộ sưu tập nghiệp vụ + `_system`, 28 chỉ mục và các trường dữ liệu; đi kèm [`schema.dbml`](03-technical/schema.dbml). |
| [ai-pipeline.md](03-technical/ai-pipeline.md) | Thuật toán tách dòng PDF 1 - 2 cột, OCR Việt - Anh, mô hình `BAAI/bge-m3` + `_BGEM3HybridHead` và số liệu kiểm thử 927 mẫu. |
| [integrations.md](03-technical/integrations.md) | Tích hợp VietQR Business API, SMTP Nodemailer và Provinces / Esgoo API. |
| [configuration.md](03-technical/configuration.md) | Toàn bộ biến môi trường của `web/` và `ai-service/`, giá trị mặc định và hành vi khi bỏ trống. |
| [tech-stack.md](03-technical/tech-stack.md) | Ngôn ngữ, framework và thư viện kèm phiên bản khai báo trong kho mã. |
| [diagrams.md](03-technical/diagrams.md) | Bộ 11 sơ đồ UML 2.5 / `dbdiagram.io` (`.png`) và biểu đồ huấn luyện; tệp nguồn tại [`drawio/`](03-technical/drawio). |

## 04-decisions

| Tệp | Mô tả |
|---|---|
| [template.md](04-decisions/template.md) | Mẫu ghi nhận quyết định kiến trúc (ADR). |
| [ADR-0001](04-decisions/ADR-0001-tach-dich-vu-ai-python.md) | Tách dịch vụ AI Python cổng `8008` kèm cầu nối dự phòng `cli.py`. |
| [ADR-0002](04-decisions/ADR-0002-mongodb-tai-lieu-nhung-va-cv-snapshot.md) | Dùng MongoDB lưu tài liệu nhúng và bản chụp `cv_snapshot` thay vì PostgreSQL. |
| [ADR-0003](04-decisions/ADR-0003-chi-muc-duy-nhat-co-dieu-kien-applications.md) | Dùng partial unique index trên `applications(job_id, candidate_id)` loại trừ `withdrawn`. |
| [ADR-0004](04-decisions/ADR-0004-ket-hop-hr-queries-va-store.md) | Kết hợp truy vấn chiếu trực tiếp `hr-queries.ts` với `store.ts`. |
| [ADR-0005](04-decisions/ADR-0005-luu-don-truoc-cham-diem-ai-dong-bo.md) | Lưu đơn xuống MongoDB trước khi chấm điểm AI đồng bộ kèm trạng thái `pending_evaluation`. |
| [ADR-0006](04-decisions/ADR-0006-hoa-tron-bge-m3-va-tin-hieu-cau-truc.md) | Hòa trộn 22% đầu mạng `BAAI/bge-m3` với 78% tín hiệu kỹ năng, kinh nghiệm, từ vựng. |
| [ADR-0007](04-decisions/ADR-0007-cookie-hmac-khong-bang-session.md) | Dùng cookie `HttpOnly` tự ký HMAC-SHA256 không lưu bảng session. |
| [ADR-0008](04-decisions/ADR-0008-luu-tep-ngoai-public-va-nen-webp.md) | Lưu tệp CV/ảnh trong `web/storage/` ngoài `public/` và nén ảnh WebP hai tầng. |

## 05-process

| Tệp | Mô tả |
|---|---|
| [coding-conventions.md](05-process/coding-conventions.md) | Quy ước phân tầng, đặt tên, kiểm tra quyền, biến môi trường, Git và cấu hình linter trong `web/` và `ai-service/`. |
| [quality-report.md](05-process/quality-report.md) | Báo cáo phân tích tĩnh (`tsc`, `ESLint`, `Ruff`, `Bandit`), đo mã trùng lặp (`jscpd` `0,30%`), quét secret (`Gitleaks`) và danh mục nợ kỹ thuật (`TC2.4`). |
| [testing.md](05-process/testing.md) | Tóm tắt nhật ký kiểm tra tĩnh (`evidence/`), bộ test tự động 5 tầng, đo độ trễ SSR/API và kiểm thử trên 200 CV PDF. |
| [test-plan-and-report.md](05-process/test-plan-and-report.md) | Kế hoạch kiểm thử 5 tầng, đặc tả 72 Test Case (`TC-01..TC-72`), báo cáo độ phủ dòng lệnh (`76,21%` Web, `81,00%` AI) và 13 Defect kèm trạng thái (`TC2.5`). |
| [ci-cd-and-operations.md](05-process/ci-cd-and-operations.md) | Kiến trúc pipeline CI/CD 6 chặng, đóng gói Docker/GHCR, lịch sử triển khai và hoàn tác trên `https://dungviec.vincode.xyz` (`TC2.6`). |
| [deployment.md](05-process/deployment.md) | Cấu hình chạy cục bộ, tự động seed/di trú dữ liệu và các điểm kiểm tra sức khỏe hệ thống. |
| [workflow.md](05-process/workflow.md) | Quy trình làm việc với Git và các bước kiểm tra trước khi bàn giao. |
| [task-assignment.md](05-process/task-assignment.md) | Bảng phân công cá nhân (`100%` khối lượng) và đối chứng 6 hạng mục bàn giao kèm link mã nguồn, commit, tính năng live (`Bước 2` & `TC2.2`). |
| [references-and-originality.md](05-process/references-and-originality.md) | Quy trình & kết quả tiền kiểm trùng lặp (`1,12% <= 20%`), đối soát giấy phép nguồn mở (`Bước 6.4`) và 16 tài liệu tham khảo chuẩn IEEE đánh dấu rõ 13 tài liệu ngoại ngữ (`TC4`). |
| [ai-usage-log.md](05-process/ai-usage-log.md) | Nhật ký 13 lượt sử dụng công cụ AI có prompt gốc và mã phiên đối chứng. |

## 06-meeting-notes

| Tệp | Mô tả |
|---|---|
| [README.md](06-meeting-notes/README.md) | Quy ước đặt tên biên bản trao đổi hướng dẫn. |
