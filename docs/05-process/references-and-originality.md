# Kiểm tra trùng lặp, bản quyền mã nguồn mở và danh mục tài liệu tham khảo (`TC4` - Minh chứng số 11)

> Mục đích: Ghi nhận quy trình và kết quả rà soát trùng lặp văn bản / mã nguồn, kiểm toán giấy phép mã nguồn mở (`Bước 6.4` Rubric), rà soát hình thức trình bày theo `Mẫu 5` và danh mục 16 tài liệu tham khảo chuẩn IEEE (có đánh dấu rõ 13 tài liệu ngoại ngữ chất lượng cao kèm bảng truy vết vận dụng và tóm tắt phản biện).
> Nguồn đối chiếu: `baocaoxong/*.docx`, `docs/05-process/evidence/13_Originality_And_License_Audit.txt`, `docs/05-process/evidence/06_JSCPD_Duplication.txt`, `Mau-5-TrinhBay-BaoCao (2).docx` (Mục 4, 5, 6) và `Rubric_Do_An_Mon_Hoc_CNPM_v2.docx` (`TC4`, `Bước 6.4`, Minh chứng số 11).
> Rà soát lần cuối: 2026-12-30

---

## 1. Quy trình kiểm tra trùng lặp theo quy định của Khoa và kết quả tiền kiểm định lượng

### 1.1. Quy trình nộp kiểm tra trùng lặp chính thức của Khoa CNTT (`Mẫu 5` Mục 4 & Mục 6)

Theo Mục 4 và Mục 6 của Quy định trình bày báo cáo đồ án (`Mẫu 5`), việc kiểm tra trùng lặp của luận văn được thực hiện theo 3 bước chuẩn:
1. **Hợp nhất và đặt tên tệp PDF đúng quy ước của Khoa:** Toàn bộ các phần đầu (Bìa chính, Bìa phụ, Phiếu nhận xét `Mẫu 5A/5B`, Lời cảm ơn, Tóm tắt Việt - Anh 150 đến 300 từ, Mục lục, Danh mục hình, Danh mục bảng), nội dung các chương (`Chương 1` đến `Chương kết luận`), `Danh mục tài liệu tham khảo` và `Phụ lục` được kết xuất thành một tệp PDF duy nhất đặt tên **`391_24810114_BaoCao.pdf`** (`<Mã đề tài>_<MSSV>_BaoCao.pdf`).
2. **Quét trên phần mềm kiểm tra đạo văn chính thức của Khoa/Trường:** Sinh viên nộp bản mềm lên cổng quản lý đề tài `projects-fit.hcmute.edu.vn` và gửi Giảng viên hướng dẫn (`ThS. Đoàn Văn Thanh Phong`) thực hiện quét kiểm tra tỷ lệ trùng lặp trên hệ thống kiểm định chính thức của Khoa/Trường (loại trừ phần trích dẫn hợp lệ và danh mục tài liệu tham khảo). Ngưỡng đạt **Mức 5 (`9,0 - 10 / 10 điểm`) của `TC4`** là **`<= 20%`** (`<= 25%` đạt Mức 4, `<= 30%` đạt Mức 3).
3. **Đính kèm báo cáo kết quả vào Hồ sơ minh chứng số 11:** Bản xuất PDF kết quả quét chính thức từ hệ thống của Khoa được lưu kèm danh mục tài liệu tham khảo này khi nộp bảo vệ hội đồng.

### 1.2. Kết quả tiền kiểm trùng lặp văn bản (`5-gram / 8-gram`), trùng lặp mã nguồn và hình thức `Mẫu 5`

Trước khi đóng gói tệp PDF nộp cổng của Khoa, toàn bộ 5 tệp chương báo cáo kỹ thuật đã hoàn thiện (`16.976` từ, `11` hình vẽ, `31` bảng đánh số) được kiểm toán tự động đối chiếu chéo với kho văn bản mẫu (`Mẫu 4`, `Mẫu 5`, `Rubric v2`, tài liệu tham chiếu ngoài) và quét mã nguồn bằng `jscpd`. Nhật ký nguyên bản lưu tại [`evidence/13_Originality_And_License_Audit.txt`](evidence/13_Originality_And_License_Audit.txt) và [`evidence/06_JSCPD_Duplication.txt`](evidence/06_JSCPD_Duplication.txt):

| Tệp chương báo cáo đã kiểm định | Số từ | Số hình / bảng | Dẫn chiếu hình & bảng | Định dạng A4 `3-2-2-2 cm` | Tương đồng `5-gram` | Tương đồng `8-gram` |
|---|---|---|---|---|---|---|
| `Bang_Phan_Cong_Va_Khoi_Luong_Cong_Viec.docx` | `964` | `0` hình / `2` bảng | `100%` (`2/2`) | Đạt (`0` lỗi) | `0,21%` | `0,00%` |
| `SRS_SDD_Dung_Viec_Chuan.docx` (`Chương 3 & 4`) | `3.905` | `8` hình / `7` bảng | `100%` (`15/15`) | Đạt (`0` lỗi) | `4,09%` | `2,05%` |
| `Bao_Cao_Phan_Tich_Tinh_Quet_Secret_Coding_Convention.docx` (`Chương 5`) | `2.284` | `0` hình / `8` bảng | `100%` (`8/8`) | Đạt (`0` lỗi) | `0,40%` | `0,00%` |
| `Bao_Cao_Trien_Khai_CICD_Va_Van_Hanh.docx` (`Chương 6`) | `2.924` | `2` hình / `7` bảng | `100%` (`9/9`) | Đạt (`0` lỗi) | `0,14%` | `0,00%` |
| `Bao_Cao_Ke_Hoach_Va_Ket_Qua_Kiem_Thu.docx` (`Chương 7`) | `6.899` | `1` hình / `7` bảng | `100%` (`8/8`) | Đạt (`0` lỗi) | `0,15%` | `0,01%` |
| **Tổng hợp toàn khối nội dung (`TOTAL`)** | **`16.976`** | **`11` hình / `31` bảng** | **`100%` (`42/42`)** | **Đạt chuẩn `Mẫu 5`** | **`1,12%` (`<= 20%`)** | **`0,48%` (`<= 20%`)** |

- **Tỷ lệ trùng lặp mã nguồn (`jscpd`):** `116 / 38.549` dòng trên `159` tệp mã nguồn = **`0,30%`** (thấp hơn 10 lần ngưỡng trần `<= 3,00%` của Rubric).

### 1.3. Rà soát nguồn gốc và giấy phép mã nguồn mở (`Bước 6.4` của Rubric)

Toàn bộ mã nguồn nghiệp vụ trong `web/src/**`, `ai-service/**` và sổ tay `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb` do sinh viên tự phát triển; các thư viện và trọng số tiền huấn luyện sử dụng trong dự án đều là phần mềm nguồn mở hợp lệ được khai báo minh bạch trong [`web/package.json`](../../web/package.json) và [`ai-service/pyproject.toml`](../../ai-service/pyproject.toml):

| Nhóm thành phần | Thư viện / Mô hình sử dụng | Giấy phép gốc | Phạm vi sử dụng và tuân thủ trong dự án |
|---|---|---|---|
| Mô hình ngôn ngữ nền | `BAAI/bge-m3` (`FlagOpen/FlagEmbedding`) | `MIT License` | Trích xuất biểu diễn ngữ nghĩa đa ngôn ngữ Việt - Anh; đầu mạng `_BGEM3HybridHead` do sinh viên tự thiết kế và huấn luyện. |
| Khung Web & Giao diện | `Next.js 16.5.3`, `React 19.3`, `Tailwind CSS 4`, `Zod 4`, `Nodemailer 10` | `MIT License` | Xây dựng ứng dụng SSR, Route Handlers, xác thực dữ liệu và gửi thư OTP/thông báo. |
| Cơ sở dữ liệu | `mongodb` Node.js Driver `7.9.1` | `Apache-2.0 License` | Kết nối, quản lý 11 collection và 28 chỉ mục dữ liệu tuyển dụng. |
| Dịch vụ AI & Học sâu | `PyTorch`, `NumPy`, `pypdf` (`BSD-3-Clause`); `FastAPI`, `Pydantic`, `python-docx`, `pdfplumber` (`MIT`) | `BSD-3-Clause` & `MIT` | Phục vụ suy luận mô hình, kiểm tra dữ liệu API và giải mã cấu trúc văn bản CV. |
| Nhận dạng chữ & Đọc PDF | `Tesseract OCR` (`Apache-2.0`); `PyMuPDF` (`AGPL-3.0`) | `Apache-2.0` & `AGPL-3.0` | Sử dụng trong đồ án nghiên cứu học thuật phi thương mại có mã nguồn công khai tại `github.com/phamkhoa18/dungviec-platform`. |

---

## 2. Danh mục tài liệu tham khảo chuẩn IEEE (Đánh dấu rõ tài liệu ngoại ngữ)

Danh mục tuân thủ đúng quy định Mục 5 của `Mẫu 5`: sử dụng thống nhất chuẩn trích dẫn **IEEE**, chia thành **hai nhóm** (*Tài liệu tiếng Việt* xếp theo chữ cái tên tác giả/cơ quan ban hành; *Tài liệu tiếng nước ngoài* xếp theo chữ cái họ tác giả đầu tiên/tổ chức), đánh số liên tục từ `[1]` đến `[16]`. Tổng số tài liệu tiếng nước ngoài chất lượng cao là **`13` tài liệu** (gồm bài báo khoa học bình duyệt, sách chuyên khảo, tiêu chuẩn quốc tế ISO/IEEE/IETF/OWASP và tài liệu kỹ thuật chính thức, vượt ngưỡng `>= 5` tài liệu của Mức 5) và đều được gắn nhãn **`[Ngoại ngữ]`** rõ ràng.

### Phần A. Tài liệu tiếng Việt (`[1]` - `[3]`)

- **[1]** Chính phủ nước Cộng hòa Xã hội Chủ nghĩa Việt Nam, *Nghị định số 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân*, ban hành ngày 17/04/2023.
- **[2]** Khoa Công nghệ Thông tin, Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh, *Quy định về bố cục, nội dung và hình thức trình bày báo cáo đồ án (Mẫu 5)*, TP. Hồ Chí Minh, Việt Nam, 2026.
- **[3]** Tổng cục Thuế và Cổng dữ liệu VietQR, "Tài liệu tích hợp API tra cứu thông tin mã số thuế doanh nghiệp," *VietQR Developer Portal*. https://www.vietqr.io/danh-sach-api/api-tra-cuu-ma-so-thue/ (truy cập 28/12/2026).

### Phần B. Tài liệu tiếng nước ngoài (`[4]` - `[16]`, tổng cộng 13 tài liệu `[Ngoại ngữ]`)

- **[4] `[Ngoại ngữ - Bài báo tạp chí]`** A. Bangor, P. T. Kortum, and J. T. Miller, "An empirical evaluation of the System Usability Scale," *International Journal of Human-Computer Interaction*, vol. 24, no. 6, pp. 574-594, 2008, doi: 10.1080/10447310802205776.
- **[5] `[Ngoại ngữ - Bài báo hội nghị ACL]`** J. Chen, S. Xiao, P. Zhang, K. Luo, D. Lian, and Z. Liu, "BGE M3-Embedding: Multi-Lingual, Multi-Functionality, Multi-Granularity Text Embeddings Through Self-Knowledge Distillation," in *Findings of the Association for Computational Linguistics: ACL 2024*, Bangkok, Thailand, 2024, pp. 2318-2335, doi: 10.18653/v1/2024.findings-acl.137.
- **[6] `[Ngoại ngữ - Bài báo hội nghị ACL]`** A. Conneau *et al.*, "Unsupervised Cross-Lingual Representation Learning at Scale," in *Proc. 58th Annual Meeting of the Association for Computational Linguistics (ACL)*, Online, 2020, pp. 8440-8451, doi: 10.18653/v1/2020.acl-main.747.
- **[7] `[Ngoại ngữ - Tiêu chuẩn IETF RFC]`** B. Desruisseaux, Ed., *Internet Calendaring and Scheduling Core Object Specification (iCalendar)*, IETF RFC 5545, Sep. 2009, doi: 10.17487/RFC5545.
- **[8] `[Ngoại ngữ - Tiêu chuẩn IEEE]`** IEEE Computer Society, *IEEE Standard for Information Technology - Systems Design - Software Design Descriptions*, IEEE Std 1016-2009, 2009, doi: 10.1109/IEEESTD.2009.5167255.
- **[9] `[Ngoại ngữ - Tiêu chuẩn ISO/IEC]`** ISO/IEC, *Systems and Software Engineering - Systems and Software Quality Requirements and Evaluation (SQuaRE) - Product Quality Model*, ISO/IEC 25010:2023, 2023.
- **[10] `[Ngoại ngữ - Tiêu chuẩn ISO/IEC/IEEE]`** ISO/IEC/IEEE, *Systems and Software Engineering - Life Cycle Processes - Requirements Engineering*, ISO/IEC/IEEE 29148:2018, 2018, doi: 10.1109/IEEESTD.2018.8559686.
- **[11] `[Ngoại ngữ - Bài báo tạp chí ACM]`** K. Järvelin and J. Kekäläinen, "Cumulated gain-based evaluation of IR techniques," *ACM Transactions on Information Systems (TOIS)*, vol. 20, no. 4, pp. 422-446, Oct. 2002, doi: 10.1145/582415.582418.
- **[12] `[Ngoại ngữ - Tài liệu kỹ thuật chính thức]`** MongoDB, Inc., "Partial Indexes and Compound Indexes," *MongoDB Server 7.0 Documentation*. https://www.mongodb.com/docs/v7.0/core/index-partial/ (truy cập 28/12/2026).
- **[13] `[Ngoại ngữ - Chuẩn bảo mật OWASP]`** OWASP Foundation, *OWASP Application Security Verification Standard (ASVS) Version 4.0.3*, Oct. 2021. https://owasp.org/www-project-application-security-verification-standard/ (truy cập 28/12/2026).
- **[14] `[Ngoại ngữ - Bài báo hội nghị NeurIPS Workshop]`** V. Sanh, L. Debut, J. Chaumond, and T. Wolf, "DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter," in *Proc. 5th Workshop on Energy Efficient Machine Learning and Cognitive Computing (NeurIPS EMC2)*, Vancouver, Canada, 2019, arXiv:1910.01108.
- **[15] `[Ngoại ngữ - Bài báo hội nghị IEEE ICDAR]`** R. Smith, "An Overview of the Tesseract OCR Engine," in *Proc. 9th International Conference on Document Analysis and Recognition (ICDAR)*, Curitiba, Brazil, 2007, vol. 2, pp. 629-633, doi: 10.1109/ICDAR.2007.4376991.
- **[16] `[Ngoại ngữ - Sách chuyên khảo]`** I. Sommerville, *Software Engineering*, 10th ed. Boston, MA, USA: Pearson, 2016.

---

## 3. Bảng truy vết vị trí trích dẫn và tóm tắt phản biện phục vụ bảo vệ (`TC4` Mức 5)

| Ký hiệu | Ngôn ngữ | Chương / Mô-đun vận dụng trong dự án | Nội dung cốt lõi và lập luận phản biện khi vận dụng vào Đúng Việc |
|---|---|---|---|
| `[1]` | Tiếng Việt | Chương 3 (`QT-05`), `cv-storage.ts`, `/api/files/cv/[id]` | Quy định CV chứa dữ liệu cá nhân nhạy cảm (SĐT, email, ngày sinh, học vấn); do đó hệ thống lưu tệp ngoài `public/`, kiểm tra quyền chủ sở hữu / HR nhận đơn và ẩn toàn bộ đánh giá nội bộ HR khỏi API ứng viên. |
| `[2]` | Tiếng Việt | Toàn bộ báo cáo luận văn & `baocaoxong/*.docx` | Chuẩn hóa lề trang A4 `3-2-2-2 cm`, phông Times New Roman, giãn dòng `1,5`, quy tắc đánh số hình/bảng theo chương và chuẩn trích dẫn IEEE. |
| `[3]` | Tiếng Việt | Chương 3 (`UC-01`, `QT-03`), `tax-lookup.ts` | Cung cấp nguồn đối chiếu trạng thái hoạt động mã số thuế doanh nghiệp khi đăng ký tài khoản HR; hệ thống bổ sung bộ đệm TTL và khóa sửa tên/địa chỉ công ty khi `verified = true`. |
| `[4]` | **`[Ngoại ngữ]`** | Chương thực nghiệm người dùng (`TC2.7`) | Thiết lập thang điểm chuẩn hóa SUS `0 - 100` (mốc chấp nhận tốt `>= 70`, xuất sắc `>= 80`) để đo lường định lượng trải nghiệm của Ứng viên và Nhà tuyển dụng. |
| `[5]` | **`[Ngoại ngữ]`** | Chương 2, Chương 4, `fit_scorer.py`, sổ tay Colab | Giải quyết giới hạn cắt cụt `512` token của BERT truyền thống bằng cửa sổ `8.192` token (dự án dùng `1.024 + 1.024 = 2.048` token cho cặp CV - JD); phản biện: dùng trực tiếp Cosine Zero-Shot chỉ đạt `Macro-F1 = 0,4464` nên dự án thiết kế thêm đầu mạng `_BGEM3HybridHead` kết hợp 18 đặc trưng cấu trúc để nâng lên `0,7220`. |
| `[6]` | **`[Ngoại ngữ]`** | Chương 2, `fit_scorer.py` (`TC-53` xuyên ngữ) | Kiến trúc XLM-RoBERTa 24 lớp huấn luyện trên 100 ngôn ngữ tạo không gian nhúng chung giữa tiếng Việt và tiếng Anh, giúp hệ thống chấm chính xác CV tiếng Anh ứng tuyển vào JD tiếng Việt. |
| `[7]` | **`[Ngoại ngữ]`** | Chương 3 (`UC-10`), `interviews.ts` (`buildIcs`) | Định nghĩa cấu trúc tệp lịch `VCALENDAR`, `VEVENT` và khối nhắc báo `VALARM` (`TRIGGER:-PT30M`), giúp ứng viên nhập lịch phỏng vấn vào Google/Apple/Outlook Calendar mà không cần cấp quyền OAuth phức tạp. |
| `[8]` | **`[Ngoại ngữ]`** | Chương 4 (`SDD`), `diagrams.md` | Phân tách thiết kế phần mềm theo các góc nhìn độc lập (Ngữ cảnh, Thành phần, Dữ liệu, Hành vi tuần tự, Triển khai), đảm bảo 100% sơ đồ khớp mã nguồn thực tế. |
| `[9]` | **`[Ngoại ngữ]`** | Chương 3 (`NFR-01..15`), Chương 7 (`TC-68..72`) | Mô hình chất lượng ISO/IEC 25010 giúp định lượng hóa các thuộc tính Hiệu năng (`p95 <= 500 ms`), Bảo mật (`timingSafeEqual`, chống XXE), Độ tin cậy (`QT-06` fallback `cli.py`) và Khả năng bảo trì (`jscpd <= 3%`). |
| `[10]` | **`[Ngoại ngữ]`** | Chương 3 (`SRS`), `requirements-spec.md`, `use-cases.md` | Quy định mọi yêu cầu chức năng (`FR-01..50`) phải đi kèm tiêu chí chấp nhận kiểm chứng được (`AC-01.1..AC-10.5`), làm cơ sở truy vết trực tiếp sang 72 Test Case ở Chương 7. |
| `[11]` | **`[Ngoại ngữ]`** | Chương 2, Chương 4 (`ai-pipeline.md`) | Phản biện: trong tuyển dụng, chỉ số `Accuracy` đơn lẻ chưa phản ánh chất lượng thứ tự ưu tiên trên bảng HR; độ đo `NDCG@k` phạt nặng khi ứng viên `Good Fit` bị đẩy xuống dưới, và mô hình của đề tài đạt `NDCG@10 = 0,9302` trên 90 nhóm JD. |
| `[12]` | **`[Ngoại ngữ]`** | Chương 4 (`ADR-0003`), `mongo-client.ts` | Cơ sở cài đặt `partialFilterExpression: { status: { $in: ["pending", ...] } }` giúp khóa cứng chống nộp đơn trùng ở tầng DB nhưng vẫn cho phép ứng viên nộp lại hợp lệ sau khi rút đơn (`withdrawn`). |
| `[13]` | **`[Ngoại ngữ]`** | Chương 5 (`TC2.4`), Chương 7 (`DEF-06..09`) | Áp dụng danh mục kiểm tra bảo mật ứng dụng web mức V2/V5/V12: kiểm tra magic-byte tệp tải lên, cấm thực thể ngoài XML (`<!ENTITY`), so sánh chữ ký HMAC thời gian hằng và quét khóa bí mật tự động trên CI. |
| `[14]` | **`[Ngoại ngữ]`** | Chương 2, sổ tay huấn luyện Colab (Baseline 1) | Dùng làm mô hình đối chứng cơ sở (`Baseline 1`): dù tốc độ nhanh và nhẹ nhưng giới hạn 512 token và đơn ngữ khiến độ chính xác trên dữ liệu CV song ngữ dài thấp hơn rõ rệt so với `BAAI/bge-m3 Hybrid`. |
| `[15]` | **`[Ngoại ngữ]`** | Chương 4, `layout_engine.py`, `ai-service/Dockerfile` | Kiến trúc nhận dạng dòng chữ quang học hai pha của Tesseract kết hợp gói ngôn ngữ `vie + eng` giải quyết thành công `15/15` tệp CV PDF bản quét ảnh không có lớp ký tự số. |
| `[16]` | **`[Ngoại ngữ]`** | Chương 5, Chương 6, Chương 7 | Cơ sở tổ chức chiến lược kiểm thử đa tầng (Unit, Integration, API, E2E, Non-Functional), quản lý vòng đời Defect có kiểm thử hồi quy và tự động hóa đường ống CI/CD có hoàn tác. |
