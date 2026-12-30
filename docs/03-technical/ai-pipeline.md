# Pipeline đọc CV/OCR và mô hình AI chấm điểm

> Mục đích: Mô tả thuật toán đọc bố cục PDF 1 - 2 cột, nhánh OCR Việt - Anh, từ điển 182 kỹ năng, kiến trúc `_BGEM3HybridHead` và số liệu huấn luyện thực tế.
> Nguồn: `ai-service/services/{cv_parser,layout_engine,entity_extractor,cv_structurer,fit_scorer}.py`, `ai-service/data/skills_taxonomy.json`, `ai-service/models/best_cvjd_model/config.json`, `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`.
> Rà soát lần cuối: 2026-12-29

## 1. Pipeline đọc tệp CV và OCR (`cv_parser.py` + `layout_engine.py`)

Luồng `handle_parse_cv_payload` (`ai-service/main.py:45-99`) xử lý theo thứ tự sau:

1. Kiểm tra `QT-01` (`cv_parser.py:25-37`): chỉ nhận `.pdf` hoặc `.docx`, `0 < size <= 5 MB`; tệp hỏng container ném `ValueError` (`HTTP 400`). Nếu request truyền thẳng `raw_text` thay vì `file_base64`, hệ thống bỏ qua bước đọc tệp và gán `extraction_method = "raw_text_input"`.
2. Đọc PDF theo từng trang (`layout_engine.py:544-582`):
   - Lấy dòng văn bản kèm hộp bao `(x0, y0, x1, y1)`, cỡ chữ và cờ in đậm qua `PyMuPDF page.get_text("dict")` (`:239-260`), chuẩn hóa Unicode `NFC` và bỏ chuỗi lỗi `(cid:x)` cùng ký tự vùng Private Use Area (`:67-86`).
   - Kiểm tra chất lượng từng trang `page_text_quality_ok` (`:263-270`): trang phải có `>= 60` ký tự chữ-số và tỷ lệ ký tự rác `<= 5%`.
   - Nếu trang không đạt, gọi `ocr_page_lines` (`:421-538`): kết xuất trang ở `120 - 250 DPI` (cạnh dài ~`2.050 px`), dùng OpenCV chuyển ảnh xám, đảo sáng-tối nếu nền tối (`mean < 95`) và chạy `CLAHE(1.5, 8x8)` khi tương phản `p95 - p5 < 105`. Gọi `tesseract -l vie+eng --oem 1 --psm 3 tsv` (timeout `25s`), bỏ từ có `conf < 25` và gom thành dòng có tọa độ. Nếu máy thiếu `tesseract`, lệnh lỗi hoặc đọc `< 5` dòng thì gọi `RapidOCR` (`PP-OCRv4` ONNX) và lấy kết quả có nhiều dòng hơn. Văn bản OCR chỉ thay lớp chữ gốc của trang nếu dài hơn lớp chữ gốc (`:561-564`).
   - Sắp xếp thứ tự đọc `order_page_lines` (`:193-233`): hàm `_find_column_split` (`:129-190`) quét `X` từ `18%` đến `78%` chiều rộng trang theo bước `2 pt`, chọn khe trắng rộng `>= 6 pt` có độ phủ dòng `<= 22%` và mỗi bên `>= max(3, 12%)` số dòng; bác bỏ khe chia nếu `>= 50%` dòng ở một phía là ngày tháng. Các dòng cắt ngang khe chia (`full`) cắt trang thành các băng ngang; mỗi băng đọc hết cột trái rồi sang cột phải.
3. Đọc `.docx` (`layout_engine.py:617-692`): duyệt header rồi duyệt tuần tự đoạn văn và bảng biểu (kể cả bảng lồng nhau) trong `body`. Nếu tổng văn bản `< 150` ký tự (chữ đặt trong TextBox), mở gói ZIP `.docx` quét toàn bộ thẻ `w:p` trong `word/document.xml`.
4. Dò kỹ năng (`entity_extractor.py:39-54`): đối sánh văn bản bỏ dấu với `skills_taxonomy.json` (`182` kỹ năng, `24` nhóm, `706` bí danh: `167` kỹ năng cứng + `15` kỹ năng mềm; bước đọc CV chỉ lấy kỹ năng cứng; `21` bí danh ngắn có tiền tố `=` chỉ khớp khi đứng riêng trong danh sách). Đặt `ocr_required = len(raw_text) < 30`.

## 2. Mô hình chấm điểm CV - JD (`fit_scorer.py`)

Hàm `evaluate_cv_jd` (`fit_scorer.py:1062-1189`) thực hiện 4 bước:

### 2.1. Đối sánh kỹ năng 3 lớp (`_match_jd_skills`, `:616-703`)
- Lớp 1 (từ điển): so khớp tên chuẩn, bảng đồng nghĩa song ngữ `REQUIRED_SKILL_SYNONYMS` (`:202-225`) và 706 bí danh taxonomy (tách kỹ năng ghép dạng `"A / B"`). Kỹ năng cứng rời rạc (`<= 2` từ thuộc nhóm ngôn ngữ lập trình, DB, framework, cloud, DevOps, AI) nếu trượt lớp 1 sẽ đưa thẳng vào `missing_skills`.
- Lớp 2 (từ khóa lõi): cắt CV thành tối đa 28 đoạn (`<= 220` ký tự). Cụm kỹ năng mở được tính khớp khi một đoạn chứa `>= 2` từ lõi với tỷ lệ `>= 0,67` (hoặc `>= 3` từ đạt `>= 0,65`); đạt `>= 0,50` được cộng `partial_credit = 0,45`.
- Lớp 3 (ngữ nghĩa `BAAI/bge-m3`): đo `sim = 0,65 * cos_cls + 0,35 * cos_mean` giữa kỹ năng (`<= 64` tokens) và đoạn CV (`<= 128` tokens). Đạt `>= 0,71` tính khớp; trong `[0,60; 0,71)` vẫn thuộc `missing_skills` nhưng cộng `partial_credit >= 0,45`.

### 2.2. Mã hóa `BAAI/bge-m3` và 18 đặc trưng cấu trúc (`:705-884`)
- Backbone `BAAI/bge-m3` (`AutoTokenizer`/`AutoModel`) mã hóa tối đa `1.024` tokens cho CV và `1.024` tokens cho JD, nối `[CLS]` chuẩn hóa L2 (`1.024`-d) với `[Masked Mean]` chuẩn hóa L2 (`1.024`-d) thành hai vector `2.048` chiều (cache trong `_emb_cache`, xóa khi vượt `256` mục).
- 18 đặc trưng cấu trúc theo đúng thứ tự nạp checkpoint (`:865-884`): `lex_cos`, `cov_jd`, `miss_jd`, `jacc_sk`, `min(1, inter/5)`, `exp_diff`, `exp_ratio`, `exp_suff`, `w_jacc`, `w_cov`, `min(1, |cv_words|/800)`, `min(1, |jd_words|/500)`, `sim_cls`, `sim_mean`, `sim_c1`, `sim_c2`, `z_cls`, `z_mean`, chuẩn hóa bằng `(x - struct_mean) / struct_std`.

### 2.3. Đầu mạng `_BGEM3HybridHead` và 3 nhánh hòa trộn (`:421-462, 892-960`)
- Tệp `bge_m3_hybrid_head.pt` (`8,39 MB`, `2.096.356` tham số): chiếu `2048 -> 256` (`shared_proj` tạo `u`, `v`), ghép `[u, v, |u - v|, u * v]` (`1.024`-d) với `struct_encoder` (`18 -> 96`) thành `1.120`-d, nhân cổng `Sigmoid(Linear(1120, 1120))` rồi qua MLP `1120 -> 256 -> 96 -> 3`.
- Tính `softmax(logits / 3.2)` nhân hệ số hiệu chỉnh `[1.0, 0.9, 1.0]` rồi chuẩn hóa lại để lấy `nn_score = q_good + 0.5 * q_pot`.
- Điểm mục tiêu `target_s` rẽ theo 3 nhánh:
  - JD không có kỹ năng xác định: `clamp(0.22 * nn_score + 0.78 * struct_s, 0.06, 0.92)`.
  - JD có kỹ năng nhưng CV khớp `0` kỹ năng và `0` điểm thành phần: nếu toàn bộ kỹ năng JD là cụm từ mở và ngữ nghĩa gần (`sim_cls >= 0.68` hoặc `text_sim >= 0.42`) thì kẹp `[0.28; 0.60]`; ngược lại bỏ qua `nn_score` và khóa trong `[0.035; 0.21]` (`3,5 - 21` điểm, nhãn `No Fit`).
  - Trường hợp có kỹ năng khớp: `struct_s = 0.56 * eff_req + 0.16 * depth + 0.14 * exp_factor + 0.10 * lex + core_bonus`, sau đó `target_s = clamp(0.22 * nn_score + 0.78 * struct_s, 0.15, 0.96)`.
- Ba xác suất trả về `(prob_no_fit, prob_potential, prob_good)` được tổng hợp ngược từ `target_s` (`:939-952`) để `S = round(100 * (prob_good + 0.5 * prob_potential), 2)` khớp nhất quán với ngưỡng `70 / 50`.
- Dự phòng runtime: nếu máy chưa tải ~2,27 GB `BAAI/bge-m3`, hàm `_encode_pair_bge` dựng vector không gian con từ trọng số của head (`:729-772`); nếu thiếu cả tệp `.pt`, hệ thống chạy `_predict_from_real_text` (`:972-1060`).

## 3. Kết quả huấn luyện và kiểm thử độc lập

Số liệu trích từ `ai-service/models/best_cvjd_model/config.json`, `benchmark_comparison.csv` và `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb` trên tập tách đồ thị lưỡng phân (`4.438` Train / `608` Val / `927` Test, `0%` trùng CV và `0%` trùng JD; đỉnh Validation ở Epoch 14 đạt Accuracy `79,11%`, Macro-F1 `0,7804`):

| Mô hình (đánh giá trên 927 mẫu Test độc lập) | Accuracy (%) | Balanced Acc (%) | Macro-F1 | Weighted-F1 | F1 No Fit | F1 Potential | F1 Good Fit |
|---|---|---|---|---|---|---|---|
| TF-IDF + Logistic Regression | 65,05 | 63,66 | 0,6419 | 0,6488 | 0,6982 | 0,5982 | 0,6293 |
| DistilBERT (EN, 512 tokens - Báo cáo 3) | 44,86 | 38,12 | 0,3779 | 0,4385 | 0,6015 | 0,2099 | 0,3224 |
| `BAAI/bge-m3` Zero-Shot Cosine | 48,22 | 45,25 | 0,4464 | 0,4683 | 0,6294 | 0,2379 | 0,4720 |
| `BAAI/bge-m3` + `_BGEM3HybridHead` (2.048 tokens) | 72,71 | 72,20 | 0,7220 | 0,7271 | 0,7619 | 0,7075 | 0,6968 |

- Xếp hạng theo 90 nhóm JD thực tế (mỗi JD có `>= 3` CV): `NDCG@5 = 0,9192`, `NDCG@10 = 0,9302`, `Recall@5 = 0,8905`.
- Kiểm thử đối chứng 100 mẫu phân tầng: `77/100` mẫu đúng (`77,00%`).
- Theo cặp ngôn ngữ trong 927 mẫu Test: `VI-VI` (`N=90`), `EN-VI` (`N=90`), `VI-EN` (`N=84`) đạt `100,00%`; `EN-EN` (`N=663`) đạt Accuracy `61,84%`, Macro-F1 `0,6023`.

Các biểu đồ `data_leakage_audit.png`, `training_curves.png` và `confusion_matrix.png` xem tại [`diagrams.md`](diagrams.md).
