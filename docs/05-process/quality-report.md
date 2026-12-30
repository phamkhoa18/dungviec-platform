# Báo cáo phân tích tĩnh, quét khóa bí mật và nợ kỹ thuật (`TC2.4`)

> Mục đích: Tổng hợp kết quả kiểm tra tĩnh, đo tỷ lệ mã trùng lặp, quét khóa bí mật trên kho Git và danh mục nợ kỹ thuật phục vụ tiêu chí `TC2.4`.
> Nguồn: `docs/05-process/evidence/*`, `web/eslint.config.mjs`, `web/tsconfig.json`, `ai-service/pyproject.toml`, `.gitignore`.
> Rà soát lần cuối: 2026-12-30

## 1. Tổng hợp kết quả phân tích tĩnh và quét bảo mật

<a id="sa-summary"></a>Toàn bộ các phép đo dưới đây được thực thi trên kho mã tại nhánh `main` (bao gồm `web/src` với 167 tệp TypeScript/React và `ai-service` với 8 tệp Python):

| Hạng mục | Công cụ & phiên bản | Phạm vi quét | Kết quả thực đo | Ngưỡng Mức 5 `TC2.4` | Log minh chứng |
|---|---|---|---|---|---|
| Kiểm tra kiểu tĩnh Web | TypeScript `tsc --noEmit` (`strict: true`) | Toàn bộ `web/src` (167 tệp) | `0` lỗi (`exit 0`) | `0` lỗi | [`evidence/01_ESLint.txt`](evidence/01_ESLint.txt) |
| Kiểm tra chuẩn mã Web | ESLint `9.x` (`core-web-vitals` + `typescript`) | Toàn bộ `web/src` (167 tệp) | `0` lỗi, `0` cảnh báo (`exit 0`) | `0` lỗi / 1.000 dòng | [`evidence/01_ESLint.txt`](evidence/01_ESLint.txt) |
| Kiểm tra chuẩn mã Python | Ruff `0.17.8` (`pyproject.toml`, `py39`) | Toàn bộ `ai-service/` (8 tệp, `4.125` dòng) | `0` lỗi (`All checks passed!`, `exit 0`) | `0` lỗi / 1.000 dòng | [`evidence/02_Ruff.txt`](evidence/02_Ruff.txt) |
| Quét bảo mật tĩnh Python (SAST) | Bandit `1.9.4` (`-r ai-service -ll`) | `3.573` dòng lệnh thực thi Python | `0` lỗi `High / Critical`, `6` lưu ý `Medium` (`exit 0`) | `0` lỗi `Blocker / Critical` | [`evidence/05_Bandit_SAST.txt`](evidence/05_Bandit_SAST.txt) |
| Đo tỷ lệ mã trùng lặp | jscpd (`--min-lines 10 --min-tokens 70`) | `159` tệp mã (`38.549` dòng, `218.689` token) | `6` cụm lặp, `116` dòng trùng (`0,30%`) | `<= 3,00%` | [`evidence/06_JSCPD_Duplication.txt`](evidence/06_JSCPD_Duplication.txt) |
| Quét khóa bí mật lịch sử Git | Gitleaks (`git --all --full-history`) | Toàn bộ lịch sử commit (`14,32 MB`) | `0` phát hiện rò rỉ (`exit 0`) | `0` secret bị lộ | [`evidence/03_Gitleaks_Git.txt`](evidence/03_Gitleaks_Git.txt) |
| Quét khóa bí mật thư mục mã | Gitleaks (`dir --redact=100`) | Bản chụp mã nguồn hiện hành (`1,96 MB`) | `0` phát hiện rò rỉ (`exit 0`) | `0` secret bị lộ | [`evidence/04_Gitleaks_Worktree.txt`](evidence/04_Gitleaks_Worktree.txt) |

## 2. Phân tích chi tiết kết quả SAST và mã trùng lặp

### 2.1. Giải trình 6 lưu ý mức trung bình (`Medium`) của Bandit trên `ai-service/`

<a id="sa-bandit"></a>Bandit ghi nhận `0` lỗi mức cao (`High`) và `6` cảnh báo mức trung bình tại 3 vị trí xử lý mô hình nội bộ và tệp Word:
1. `B614` tại `ai-service/services/fit_scorer.py:409` (1 mục): gọi `torch.load(..., weights_only=False)` để nạp tệp trọng số cục bộ `bge_m3_hybrid_head.pt` do chính đề tài huấn luyện (chứa từ điển `state_dict` cùng vector chuẩn hóa `struct_mean`, `struct_std`). Đường dẫn cố định trong thư mục mô hình máy chủ, không bao giờ nạp tệp `.pt` từ người dùng tải lên.
2. `B615` tại `ai-service/services/fit_scorer.py:511-515` (4 mục): gọi `AutoTokenizer.from_pretrained` và `AutoModel.from_pretrained` cho mô hình `BAAI/bge-m3`. Hệ thống luôn ưu tiên nạp ngoại tuyến từ bộ đệm cục bộ (`local_files_only=True`), chỉ tải từ Hugging Face khi máy chạy lần đầu chưa có bộ đệm.
3. `B314` tại `ai-service/services/layout_engine.py:674` (1 mục): dùng `ET.fromstring` để đọc văn bản từ các hộp `TextBox` của tệp `.docx` khi `python-docx` bỏ sót. Ngay trước dòng này (`layout_engine.py:667-673`), mã nguồn đã kiểm tra kích thước giải nén `word/document.xml <= 10 MB` (chống nén bom ZIP) và từ chối mọi tài liệu chứa thẻ `<!DOCTYPE` hoặc `<!ENTITY` (chống tấn công thực thể XML).

### 2.2. Chi tiết 6 cụm mã trùng lặp (`0,30%`) từ `jscpd`

<a id="sa-duplication"></a>Tỷ lệ trùng lặp toàn dự án đạt `0,30%` (`116 / 38.549` dòng), trong đó khối Python `ai-service/` đạt `0,00%`. Sáu đoạn lặp nhỏ ở phía `web/src/` gồm:
- `app/api/cv-profiles/[id]/route.ts` và `reparse/route.ts` (10 dòng): bước kiểm tra phiên đăng nhập và tìm hồ sơ CV thuộc người dùng hiện tại.
- `app/api/media/upload/route.ts` (12 dòng): khung trả phản hồi lỗi kiểm tra tệp ảnh ở nhánh `POST` và `DELETE`.
- `app/viec-lam/[slug]/page.tsx` (12 dòng): cấu trúc hiển thị huy hiệu thông tin tóm tắt tin tuyển dụng.
- `components/hr/applicant-detail.tsx` và `cv-preview-dialog.tsx` (32 dòng): thanh nút mở nhanh và tải tệp CV gốc.
- `components/shared/image-upload-field.tsx` (16 dòng): khung nút chọn tệp ảnh và xem trước khi cắt ảnh.
- `lib/hr/hr-queries.ts` (34 dòng): bước ghép thông tin tóm tắt công ty và tin đăng trong truy vấn thống kê HR.

Các cụm trên đều dưới 35 dòng và tách riêng theo ngữ cảnh giao diện/route để giữ rõ luồng đọc nên không gây rủi ro bảo trì.

## 3. Kiểm soát khóa bí mật và tách cấu hình môi trường

<a id="sec-scan"></a>Bên cạnh việc quét tự động bằng Gitleaks trên toàn bộ lịch sử Git và cây thư mục làm việc (`0` rò rỉ), dự án áp dụng bốn lớp bảo vệ cấu hình:
1. Tệp `.gitignore` chặn toàn bộ `.env`, `.env.*` (chỉ mở ngoại lệ cho `!.env.example`), đồng thời chặn tệp dữ liệu chạy thật `database/mongodb_collections.json` và thư mục tệp người dùng `web/storage/media/*`, `web/storage/cvs/*` (trừ 4 CV mẫu phục vụ khởi tạo).
2. Tệp `web/.env.example` chỉ chứa tên biến và giá trị rỗng hoặc địa chỉ cục bộ (`mongodb://127.0.0.1:27017`, `http://127.0.0.1:8008`), không lưu mật khẩu ứng dụng Gmail hay khóa ký thật.
3. Trong `web/src/lib/db/store.ts:47-62`, hàm `getSessionSecret()` bắt buộc biến `JWT_SECRET` dài tối thiểu 16 ký tự khi chạy ở `NODE_ENV=production`; ở môi trường phát triển nếu bỏ trống sẽ tự sinh khóa ngẫu nhiên 32 byte trong bộ nhớ thay vì ghi khóa cứng trong mã nguồn.
4. Khi chạy Gitleaks, cờ `--redact=100` luôn được bật để không in giá trị nhạy cảm ra nhật ký nếu có phát hiện.

## 4. Danh mục nợ kỹ thuật và kế hoạch xử lý

<a id="td-list"></a>Bảng dưới đây ghi nhận thẳng thắn 5 khoản nợ kỹ thuật đang tồn tại trong hệ thống kèm kế hoạch khắc phục:

| Mã | Hạng mục nợ kỹ thuật | Vị trí liên quan | Mức ưu tiên | Kế hoạch xử lý |
|---|---|---|---|---|
| `TD-01` | Ba API đọc (`/api/notifications`, `/api/interviews`, `/api/jobs?q=`) còn gọi `readDb()` nạp chung dữ liệu vào bộ nhớ | `web/src/app/api/{notifications,interviews,jobs}/route.ts` | Cao | Chuyển sang truy vấn chiếu trực tiếp trên MongoDB theo chỉ mục giống `hr-queries.ts` để giữ `p95 < 300 ms` khi dữ liệu tăng |
| `TD-02` | Mật khẩu tài khoản mẫu dùng chung chuỗi salt tĩnh để tương thích dữ liệu seed; đổi mật khẩu chưa bắt nhập lại mật khẩu cũ | `web/src/lib/db/store.ts:59-70`, `app/api/auth/me/route.ts` | Cao | Sinh salt ngẫu nhiên 16 byte riêng cho mỗi tài khoản mới, tự nâng cấp hash cũ ở lần đăng nhập kế tiếp và yêu cầu mật khẩu cũ tại `PUT /api/auth/me` |
| `TD-03` | Cookie phiên không lưu bảng phiên trên máy chủ và chưa giới hạn tần suất gọi `/api/auth/login` | `web/src/lib/db/store.ts:102-135`, `app/api/auth/login/route.ts` | Trung bình | Bổ sung bộ đếm giới hạn số lần đăng nhập sai theo IP và bảng danh sách thu hồi phiên khi người dùng đổi mật khẩu |
| `TD-04` | Chưa tách bộ kiểm thử đơn vị tự động (`vitest`/`pytest`) và tệp quy trình GitHub Actions | `web/`, `ai-service/` | Trung bình | Bổ sung bộ test đơn vị cho `status.ts`, `interviews.ts`, `cv_parser.py`, `fit_scorer.py` và chạy tự động `tsc`, `eslint`, `ruff`, `gitleaks` trên GitHub Actions |
| `TD-05` | Chấm điểm AI thực hiện đồng bộ trong luồng nộp đơn và tệp CV lưu trên ổ đĩa cục bộ `web/storage/` | `web/src/app/api/applications/route.ts`, `lib/files/cv-storage.ts` | Thấp | Đóng gói `Docker Compose`, chuyển kho tệp sang lưu trữ đối tượng chuẩn S3 và tách hàng đợi nền khi cần chấm hàng trăm CV scan cùng lúc |
