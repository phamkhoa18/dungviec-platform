# Quy trình làm việc

> Mục đích: Ghi lại cách quản lý nhánh Git, quy trình kiểm tra trước khi chốt mã và cách tách tệp nháp khỏi kho mã nguồn.
> Nguồn: Lịch sử `git log`, `.gitignore`, `.github/workflows/ci-cd.yml`, `web/package.json`.
> Rà soát lần cuối: 2026-12-30

## 1. Quy trình làm việc với Git

- Kho mã chính đặt trên nhánh `main` (`https://github.com/phamkhoa18/dungviec-platform.git`), thực hiện bởi 1 sinh viên, gom commit theo từng mốc tính năng hoàn chỉnh (khởi tạo giao diện, chuyển sang MongoDB `456db37`, tích hợp bộ lọc HR & từ chối hàng loạt `8f798b8`, cập nhật mô hình AI và hồ sơ tài liệu).
- Các thư mục chứa dữ liệu nhị phân tạm, tệp khóa môi trường và bản nháp báo cáo cá nhân được chặn trong `.gitignore`: `web/storage/`, `web/.env*` (trừ `web/.env.example`), `ketqua/`, `tailieubaocao_chuan/`, `filebaocao/`, `thamkhaonhomkhac/`.
- Thư mục `docs/` (gồm tài liệu `.md`, đặc tả `schema.dbml`, `openapi-*.yaml`, sơ đồ `drawio/dungviec.drawio`, ảnh `.png` và log `evidence/`) được giữ trong phạm vi theo dõi của Git để đối chiếu trực tiếp với mã nguồn.

## 2. Các bước kiểm tra trước khi chốt phiên bản

Trước khi tạo commit hoặc đóng gói nộp bài, chạy lần lượt các lệnh sau từ thư mục gốc:

```bash
# 1. Kiểm tra kiểu, ESLint và Unit Test phía Web
(cd web && npx next typegen && npx tsc --noEmit && npm run lint && npm test)

# 2. Kiểm tra Ruff, Bandit và Unit Test phía AI Service
ruff check ai-service && bandit -r ai-service -lll && python3 -m unittest discover -s ai-service/tests -v

# 3. Quét khóa bí mật trên cây thư mục làm việc
gitleaks detect --no-git --source . --redact
```

## 3. Tự động hóa CI/CD trên GitHub Actions

Mỗi thao tác `git push` lên nhánh `main` hoặc đẩy thẻ phát hành `v*.*.*` tự động kích hoạt quy trình 6 chặng `.github/workflows/ci-cd.yml` (phân tích tĩnh, kiểm thử tự động, quét bảo mật, build sản phẩm, đóng gói đẩy GHCR và triển khai tự động kèm tự hoàn tác trên `https://dungviec.vincode.xyz`). Chi tiết vận hành xem tại [`ci-cd-and-operations.md`](ci-cd-and-operations.md).
