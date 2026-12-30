# Quy trình làm việc

> Mục đích: Ghi lại cách quản lý nhánh Git, quy trình kiểm tra trước khi chốt mã và cách tách tệp nháp khỏi kho mã nguồn.
> Nguồn: Lịch sử `git log` (34 commit), `.gitignore`, `web/package.json`.
> Rà soát lần cuối: 2026-12-29

## 1. Quy trình làm việc với Git

- Kho mã chính đặt trên nhánh `main` (`https://github.com/phamkhoa18/dungviec-platform.git`), thực hiện bởi 1 sinh viên, gom commit theo từng mốc tính năng hoàn chỉnh (khởi tạo giao diện, chuyển sang MongoDB `456db37`, tích hợp bộ lọc HR & từ chối hàng loạt `8f798b8`, cập nhật mô hình AI và hồ sơ tài liệu).
- Các thư mục chứa dữ liệu nhị phân tạm, tệp khóa môi trường và bản nháp báo cáo cá nhân được chặn trong `.gitignore`: `web/storage/`, `web/.env*` (trừ `web/.env.example`), `ketqua/`, `tailieubaocao_chuan/`, `filebaocao/`, `thamkhaonhomkhac/`.
- Thư mục `docs/` (gồm tài liệu `.md`, đặc tả `schema.dbml`, `openapi-*.yaml`, sơ đồ `drawio/dungviec.drawio`, ảnh `.png` và log `evidence/`) được giữ trong phạm vi theo dõi của Git để đối chiếu trực tiếp với mã nguồn.

## 2. Các bước kiểm tra trước khi chốt phiên bản

Trước khi tạo commit hoặc đóng gói nộp bài, chạy lần lượt các lệnh sau từ thư mục gốc:

```bash
# 1. Kiểm tra kiểu và ESLint phía Web
(cd web && npx tsc --noEmit && npm run lint)

# 2. Kiểm tra dịch vụ AI trả lời đúng qua CLI
echo '{"action":"health","payload":{}}' | python3 ai-service/cli.py

# 3. Quét khóa bí mật trên cây thư mục làm việc
gitleaks dir --redact=100 --no-banner --no-color web ai-service scripts
```

## 3. Phần chưa thiết lập

Kho mã chưa cấu hình GitHub Actions tự động chạy trên mỗi lần push và chưa áp dụng quy tắc khóa nhánh từ xa (branch protection); mọi bước kiểm tra ở mục 2 hiện chạy cục bộ trên máy phát triển.
