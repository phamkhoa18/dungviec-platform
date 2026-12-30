# Bộ sơ đồ thiết kế hệ thống

> Mục đích: Tập hợp 11 sơ đồ thiết kế, triển khai và kiểm thử UML 2.5 / `dbdiagram.io` khớp với mã nguồn hiện tại cùng 3 biểu đồ thực nghiệm mô hình AI.
> Nguồn: `docs/03-technical/drawio/dungviec.drawio`, `docs/03-technical/drawio/dungviec-cicd.drawio`, `docs/03-technical/drawio/dungviec-testing.drawio`, `docs/03-technical/schema.dbml`, `web/src/**`, `ai-service/**`, `.github/workflows/**`.
> Rà soát lần cuối: 2026-12-30

Tệp nguồn chỉnh sửa:
- Các sơ đồ kiến trúc và nghiệp vụ UML 2.5 (7 trang): [`drawio/dungviec.drawio`](drawio/dungviec.drawio) (mở bằng app.diagrams.net hoặc Draw.io Desktop).
- Các sơ đồ pipeline CI/CD và triển khai VPS (2 trang): [`drawio/dungviec-cicd.drawio`](drawio/dungviec-cicd.drawio).
- Sơ đồ kiến trúc chiến lược kiểm thử 5 tầng (1 trang): [`drawio/dungviec-testing.drawio`](drawio/dungviec-testing.drawio).
- Lược đồ cơ sở dữ liệu MongoDB: [`schema.dbml`](schema.dbml) (mở bằng https://dbdiagram.io).

Mỗi sơ đồ dưới đây ghi rõ tệp mã nguồn đã dùng để đối chiếu.

## 1. Quy trình nghiệp vụ 3 làn (Activity Diagram)

Đối chiếu với: `web/src/app/api/jobs/route.ts`, `web/src/app/api/applications/route.ts`, `web/src/lib/hr/hr-server.ts`, `web/src/lib/recruitment/status.ts`.

![Hình 3.1. Sơ đồ hoạt động quy trình tuyển dụng theo ba làn](diagrams/H3_1_quy_trinh_swimlane.png)

## 2. Sơ đồ Use Case tổng quát (`UC-01` đến `UC-10`)

Đối chiếu với: 15 tệp `web/src/app/**/page.tsx`, 33 tệp `web/src/app/api/**/route.ts` và [`../01-business/use-cases.md`](../01-business/use-cases.md).

![Hình 3.2. Sơ đồ Use Case tổng quát của hệ thống Đúng Việc](diagrams/H3_2_use_case.png)

## 3. Sơ đồ ngữ cảnh hệ thống (Context Diagram)

Đối chiếu với: `web/src/lib/services/{tax-lookup,mail-service,location-service}.ts`.

![Hình 4.1. Sơ đồ ngữ cảnh của hệ thống Đúng Việc](diagrams/H4_1_ngu_canh.png)

## 4. Sơ đồ thành phần kiến trúc (Component Diagram)

Đối chiếu với: `web/src/lib/jobs/public-jobs.ts`, `web/src/lib/db/{server-auth,store,ai-client}.ts`, `web/src/lib/hr/hr-queries.ts`, `ai-service/{main,cli}.py`.

![Hình 4.2. Sơ đồ thành phần hệ thống](diagrams/H4_2_kien_truc_component.png)

## 5. Sơ đồ phân nhóm API Web và giao tiếp Dịch vụ AI

Đối chiếu với: 33 tệp `route.ts` trong `web/src/app/api/`, 5 endpoint trong `ai-service/main.py` và [`api-spec.md`](api-spec.md).

![Hình 4.3. Sơ đồ phân nhóm API Web và giao tiếp Dịch vụ AI](diagrams/H4_3_so_do_api.png)

## 6. Lược đồ cơ sở dữ liệu MongoDB (`dbdiagram.io`)

Đối chiếu với: `web/src/lib/db/types.ts`, `web/src/lib/db/mongo-client.ts:87-162` (28 chỉ mục) và [`schema.dbml`](schema.dbml).

![Hình 4.4. Lược đồ cơ sở dữ liệu MongoDB thiết kế theo chuẩn dbdiagram.io](diagrams/H4_4_csdl_dbdiagram.png)

## 7. Sơ đồ tuần tự luồng nộp đơn và chấm điểm AI (Sequence Diagram)

Đối chiếu với: `web/src/app/api/applications/route.ts`, `web/src/lib/hr/hr-server.ts` (`buildCvSnapshot`, `scoreApplication`, `upsertAiEvaluation`), `ai-service/services/{layout_engine,fit_scorer}.py`.

![Hình 4.5. Sơ đồ tuần tự luồng nộp đơn ứng tuyển và chấm điểm AI](diagrams/H4_5_tuan_tu_uml.png)

## 8. Sơ đồ triển khai hệ thống (Deployment Diagram)

Đối chiếu với: `web/.env.example`, `web/src/lib/db/mongo-client.ts`, `web/src/lib/files/{cv-storage,media-storage}.ts`, `ai-service/config.py`.

![Hình 4.6. Sơ đồ triển khai hệ thống theo cấu hình dự án](diagrams/H4_6_trien_khai_uml.png)

## 9. Sơ đồ luồng pipeline CI/CD 6 chặng và tự động hoàn tác

Đối chiếu với: `.github/workflows/ci-cd.yml`, `.github/workflows/uptime-monitor.yml`, `web/src/app/api/health/route.ts` và [`../05-process/ci-cd-and-operations.md`](../05-process/ci-cd-and-operations.md).

![Hình 6.1. Luồng thực thi pipeline CI/CD 6 chặng và cơ chế tự động hoàn tác](diagrams/H6_1_cicd_pipeline.png)

## 10. Sơ đồ kiến trúc triển khai cô lập trên VPS qua Cloudflare Tunnel

Đối chiếu với: `web/Dockerfile`, `ai-service/Dockerfile`, `docker-compose.yml` và cấu hình `/srv/apps/dungviec` trên máy chủ Ubuntu 24.04 (`https://dungviec.vincode.xyz`).

![Hình 6.2. Kiến trúc triển khai cô lập trên máy chủ Ubuntu VPS qua Cloudflare Tunnel](diagrams/H6_2_kien_truc_trien_khai.png)

## 11. Sơ đồ kiến trúc chiến lược kiểm thử 5 tầng và kiểm soát độ phủ trên CI/CD

Đối chiếu với: `web/tests/{unit,integration,api,e2e,nonfunctional}/*.test.ts`, `ai-service/tests/test_*.py`, `.github/workflows/ci-cd.yml` (Chặng 2) và [`../05-process/test-plan-and-report.md`](../05-process/test-plan-and-report.md).

![Hình 7.1. Kiến trúc chiến lược kiểm thử năm tầng và cổng kiểm soát độ phủ trên CI/CD](diagrams/H7_1_chien_luoc_kiem_thu.png)

## 12. Biểu đồ thực nghiệm huấn luyện mô hình AI

Xuất từ sổ tay `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb` (chi tiết số liệu tại [`ai-pipeline.md`](ai-pipeline.md)):

![Kiểm toán chống rò rỉ dữ liệu thực thể](diagrams/data_leakage_audit.png)

![Đường cong huấn luyện qua các epoch](diagrams/training_curves.png)

![Ma trận nhầm lẫn trên tập Test độc lập](diagrams/confusion_matrix.png)
