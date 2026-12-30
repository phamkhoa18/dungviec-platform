# Kiểm thử, phân tích tĩnh và đo độ trễ

> Mục đích: Ghi lại cách kiểm tra hệ thống hiện có, kết quả chạy ESLint/Ruff/Gitleaks và số liệu đo độ trễ trang SSR cùng API.
> Nguồn: `docs/05-process/evidence/*`, `ai-service/models/best_cvjd_model/config.json`, `dataset_200_cv_pdfs/`, kết quả đo trên máy cục bộ ngày 28/12/2026.
> Rà soát lần cuối: 2026-12-30

Việc kiểm chứng hệ thống dựa trên 5 tầng kiểm thử tự động tích hợp ngưỡng độ phủ `>= 70%` trên CI (`web/tests/{unit,integration,api,e2e,nonfunctional}/*.test.ts` đạt `76,21%` độ phủ dòng với `c8` và `ai-service/tests/test_*.py` đạt `81,00%` độ phủ dòng với `coverage.py` - xem toàn bộ đặc tả 72 Test Case và 13 Defect tại [`test-plan-and-report.md`](test-plan-and-report.md)), kết hợp phân tích tĩnh, quét khóa bí mật, kiểm thử thực nghiệm mô hình AI / kho 200 CV và đo độ trễ HTTP trực tiếp trên dữ liệu MongoDB.

## 1. Phân tích tĩnh và quét khóa bí mật (`evidence/`)

| Hạng mục | Lệnh chạy | Kết quả | Tệp nhật ký |
|---|---|---|---|
| Kiểm tra kiểu TypeScript | `(cd web && npx tsc --noEmit)` | `0` lỗi, `exit 0` | [`evidence/01_ESLint.txt`](evidence/01_ESLint.txt) |
| ESLint (`web/`) | `(cd web && npm run lint -- --format stylish)` | `167` tệp, `0` lỗi, `0` cảnh báo, `exit 0` | [`evidence/01_ESLint.txt`](evidence/01_ESLint.txt) |
| Ruff (`ai-service/`) | `ruff check ai-service` | `8` tệp, `0` lỗi (`All checks passed!`), `exit 0` | [`evidence/02_Ruff.txt`](evidence/02_Ruff.txt) |
| Bandit SAST (`ai-service/`) | `bandit -r ai-service -ll` | `3.573` LOC, `0` lỗi `High/Critical`, `6` lưu ý `Medium`, `exit 0` | [`evidence/05_Bandit_SAST.txt`](evidence/05_Bandit_SAST.txt) |
| Trùng lặp mã (`jscpd`) | `jscpd web/src ai-service --min-lines 10 --min-tokens 70` | `159` tệp (`38.549` dòng), `116` dòng trùng (`0,30% <= 3%`), `exit 0` | [`evidence/06_JSCPD_Duplication.txt`](evidence/06_JSCPD_Duplication.txt) |
| Gitleaks lịch sử Git | `gitleaks git --redact=100 --no-banner --no-color --log-opts='--all --full-history' .` | `37` commit (`14,32 MB`), `0` rò rỉ, `exit 0` | [`evidence/03_Gitleaks_Git.txt`](evidence/03_Gitleaks_Git.txt) |
| Gitleaks cây làm việc | `gitleaks dir --redact=100 --no-banner --no-color .` | `1,96 MB` mã nguồn & tài liệu, `0` rò rỉ, `exit 0` | [`evidence/04_Gitleaks_Worktree.txt`](evidence/04_Gitleaks_Worktree.txt) |

Phân tích chi tiết các chỉ số chất lượng mã và danh mục nợ kỹ thuật xem tại [`quality-report.md`](quality-report.md).

## 2. Kiểm thử mô hình AI và bộ 200 tệp CV PDF

- Tập Test độc lập `927` mẫu (`0%` trùng CV và `0%` trùng JD với Train/Val, tái lập trong `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`): Accuracy `72,71%`, Balanced Accuracy `72,20%`, Macro-F1 `0,7220`, xếp hạng trên 90 nhóm JD đạt `NDCG@5 = 0,9192`, `NDCG@10 = 0,9302`, `Recall@5 = 0,8905`.
- Bộ 100 mẫu phân tầng cố định (`ketqua/extracted/test_100_samples_evaluation.xlsx`): `77/100` mẫu khớp nhãn (`77,00%`).
- Bộ `dataset_200_cv_pdfs/` (200 tệp PDF thuộc 10 nhóm ngành, có 15 tệp scan): tốc độ đọc CV chữ trung bình `0,23s/CV`, OCR trang scan `0,8 - 1,5s/trang` (đọc được `15/15` tệp scan), kết quả đã nạp vào `database/mongodb_collections.json` (202 `cv_profiles`, 201 `applications`).

## 3. Đo độ trễ trang SSR và API đọc trên máy cục bộ

Môi trường đo: Apple M1 (8 nhân, RAM 16 GB, macOS `darwin 25.5.0`), Node.js `v26.0.0`, MongoDB local (`219` users, `17` companies, `23` jobs, `202` CVs, `201` applications, `28` chỉ mục), tiến trình `next dev` (`16.4.2` Turbopack).

### 3.1. Phản hồi HTML SSR (trung bình 5 lượt sau làm nóng; cam kết `<= 2.500 ms`)

| Đường dẫn | Trung bình (ms) | Khoảng (ms) | Dung lượng |
|---|---|---|---|
| `/` | `306,0` | `288,8 - 349,5` | `105.276 B` |
| `/viec-lam` | `283,4` | `280,0 - 285,1` | `148.272 B` |
| `/tai-khoan-demo` | `414,8` | `354,8 - 546,6` | `385.926 B` |
| `/nha-tuyen-dung/ung-vien` (khung HTML + API trang đầu) | `~209,4` | `31,0 + 178,4` | HTML + 20 đơn |
| `/ung-vien/tai-khoan` (khung HTML + API đơn ứng viên) | `~209,9` | `35,6 + 174,3` | HTML + JSON |

### 3.2. Độ trễ 8 kịch bản API đọc (30 lượt tuần tự/kịch bản; cam kết `p95 <= 500 ms`)

| Kịch bản | Cơ chế truy vấn | Mean (ms) | `p50` (ms) | `p95` (ms) | Lỗi |
|---|---|---|---|---|---|
| `GET /api/applications?compact=1&fit=Good%20Fit&page=1&limit=20` (HR) | `hr-queries.ts` | `175,2` | `162,5` | `259,9` | `0%` |
| `GET /api/applications?compact=1&jobId=<id>&sortBy=score_desc&page=1&limit=20` (HR) | `hr-queries.ts` | `178,4` | `151,4` | `319,7` | `0%` |
| `GET /api/applications` (Ứng viên) | `hr-queries.ts` | `174,3` | `155,1` | `342,8` | `0%` |
| `GET /api/jobs?city=ho-chi-minh&category=cong-nghe&limit=20` | Lọc có chỉ mục | `214,1` | `175,6` | `414,4` | `0%` |
| `GET /api/hr/analytics?days=30` (HR) | `hr-queries.ts` | `254,2` | `220,9` | `472,8` | `0%` |
| `GET /api/notifications?limit=20` | `readDb()` | `382,7` | `325,9` | `672,1` | `0%` |
| `GET /api/jobs?q=developer&limit=20` | `readDb()` | `262,3` | `158,2` | `684,8` | `0%` |
| `GET /api/interviews` (HR) | `readDb()` | `396,4` | `323,3` | `881,8` | `0%` |

### 3.3. Thử tải đồng thời 50 người dùng ảo (`50 VU x 10 request = 500 request`)

- Tỷ lệ lỗi HTTP: `0 / 500` (`0,00%`).
- Tổng thời gian trên tiến trình đơn `next dev`: `141,6 giây` (`3,5 req/s`, `p50 = 11.946,7 ms`, `p95 = 29.699,8 ms`), do 3 kịch bản dùng `readDb()` nạp lại 11 bộ sưu tập gây xếp hàng I/O.
