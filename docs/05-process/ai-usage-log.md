# Nhật ký sử dụng công cụ AI

> Mục đích: Ghi lại các lượt sử dụng trợ lý AI có thể đối chiếu với lịch sử phiên làm việc của Antigravity và Codex trong quá trình thực hiện đề tài `391`.
> Nguồn: Hồ sơ nhật ký sử dụng AI đã nộp (SV: Phạm Đăng Khoa - `24810114`), lịch sử phiên Antigravity và Codex, lịch sử commit Git.
> Rà soát lần cuối: 2026-12-29

## 1. Công cụ sử dụng và cách kiểm chứng

| Công cụ | Model ghi trong bản ghi phiên | Phạm vi hỗ trợ | Cách sinh viên kiểm tra lại |
|---|---|---|---|
| Antigravity | `gemini-4-argon`, `gemini-4-hydrogen`, `gemini-4-neon`, `claude-opus-4-6-thinking` | Tra cứu cơ chế đọc bố cục PDF, góp ý giao diện biểu mẫu HR, thêm bộ lọc ứng viên & từ chối hàng loạt, rà soát tài liệu SRS/SDD | Chạy thử trên tệp CV 2 cột / CV scan thật, kiểm tra lưu trữ MongoDB, chạy `tsc --noEmit` và `npm run lint` |
| Codex | `gpt-6.3-astra`, `gpt-6.2-sol` | Giải thích 18 đặc trưng & đầu mạng phân loại, hỗ trợ tổng hợp dự thảo báo cáo tuần 10 - 15 và rà chéo bảng Metric với mã nguồn | Đối chiếu từng con số với `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`, `config.json` và tệp Excel 100 mẫu |

Mười ba lượt dưới đây giữ nguyên văn prompt gốc của sinh viên (kể cả lỗi gõ phím lúc trao đổi), thời gian theo giờ Việt Nam (`UTC+7`) và mã phiên để đối chiếu.

---

## 2. Các lượt trao đổi tiêu biểu có mã phiên đối chứng

### 01. Rà soát bộ đọc CV
- Thời gian & công cụ: `08/11/2026, 21:14:39` ; Antigravity (`gemini-4-argon`) ; phiên `8c61703d`, bước `86`.
- Prompt gốc:
  > à h cái module Module Bóc tách CV đa bố cục & Trích xuất thực thể (CV Parser V2)
  >
  > theo bạn như v đã chuẩn chưa cơ chế như nào nói rõ tôi nghe thử
- Phần AI hỗ trợ: Giải thích các bước đọc bố cục dòng và lấy thông tin từ tệp CV.
- Kiểm chứng của sinh viên: Yêu cầu giải thích cơ chế trước khi chọn hướng cài đặt; đối chiếu tại Báo cáo tuần 4 và `ai-service/services/cv_parser.py`.

### 02. Báo cáo thử nghiệm chuyển đổi mô hình
- Thời gian & công cụ: `10/11/2026, 17:05:53` ; Antigravity (`gemini-4-argon`) ; phiên `2701441f`, bước `24`.
- Prompt gốc:
  > hiện tại nhu này ở báo cáo làn 3 á tôi up lên r nhma lúc đó sài mô hình disten nó ko ok á , và h tôi có sửa lại chuẩn ở BaoCaoTuan3_TLCN của tailieuchuan r á nhma theo thứ tự phải thành tuần 5 hỉu k nên là bạn làm 1 cái cho báo cáo tuẩn 5 vể cái đó tại vì tuần 3 đã là cái mô hình kia r hỉu ko lên planb
- Phần AI hỗ trợ: Lập dàn ý báo cáo tuần 5 cho đợt chuyển sang mô hình `BAAI/bge-m3`.
- Kiểm chứng của sinh viên: Phân định rõ mốc DistilBERT thuộc tuần 3 và `BAAI/bge-m3` thuộc tuần 5; đối chiếu số liệu với notebook huấn luyện và `config.json`.

### 03. Chọn cách hiển thị nội dung CV theo `raw_text`
- Thời gian & công cụ: `26/11/2026, 13:53:49` ; Antigravity (`claude-opus-4-6-thinking`) ; phiên `cb79dff0`, bước `590`.
- Prompt gốc:
  > ý là như này việc bóc tách tôi thấy khó và phải train mô hình
  >
  > tôi nghĩ nên lên plan loại bỏ cái đó và thành 1 dạng kiểu ko cần bóc tách bạn thấy ok ko kiểu các phần thành dạng nd á và chỉ cần 1 mô hình về so sánh CV và JD như trc để giảm thiểu thôi hỉu k giống vc làm hổm vài á tại cái này là tiểu luận thôi á, lên plan
- Phần AI hỗ trợ: Phân tích cách hiển thị văn bản `raw_text` cạnh bản PDF gốc và giữ mô hình chấm điểm CV - JD làm trọng tâm.
- Kiểm chứng của sinh viên: Chủ động cắt bỏ phần huấn luyện tách mục riêng để vừa sức 1 sinh viên; kiểm tra qua hộp thoại `CvPreviewDialog` 2 tab trên web.

### 04. Kiểm tra biểu mẫu đăng và sửa tin tuyển dụng
- Thời gian & công cụ: `27/11/2026, 19:17:09` ; Antigravity (`gemini-4-hydrogen`) ; phiên `ec8b71ba`, bước `467`.
- Prompt gốc:
  > kiẻm tra lại cái Đăng tin tuyển dụng mới
  > và edit tin đã chuẩn chưa , uxui ok chưa á tôi thấy chưa ổn làm hoàn chỉnhh nhé
- Phần AI hỗ trợ: Rà soát bố cục và kiểm tra đầu vào của hộp thoại tạo/sửa tin tuyển dụng.
- Kiểm chứng của sinh viên: Kiểm thử trực tiếp hai thao tác trên trình duyệt; đối chiếu `web/src/components/hr/job-form-dialog.tsx` và Báo cáo tuần 9.

### 05. Xác nhận lưu trữ trên MongoDB thật
- Thời gian & công cụ: `28/11/2026, 15:34:43` ; Antigravity (`gemini-4-hydrogen`) ; phiên `ec8b71ba`, bước `1906`.
- Prompt gốc:
  > ủa json là sao cái này ko phải sài mongodb à
- Phần AI hỗ trợ: Phân biệt tệp seed `database/mongodb_collections.json` với cơ sở dữ liệu MongoDB đang chạy.
- Kiểm chứng của sinh viên: Hỏi lại để xác nhận toàn bộ đọc/ghi runtime chạy trên MongoDB; đối chiếu `web/src/lib/db/store.ts` và commit `456db37`.

### 06. Bổ sung bộ lọc nhanh và từ chối hàng loạt cho HR
- Thời gian & công cụ: `11/12/2026, 18:07:10` ; Antigravity (`gemini-4-neon`) ; phiên `fbd72229`, bước `0`.
- Prompt gốc:
  > tình hình là thầy tôi kêu cần update 1 số cái này
  >
  > có thêm tìm kiếm nhanh + sắp xếp theo điểm, ngày nộp cv,... , có nút gửi từ chối CV chưa phù hợp hàng loạt
  >
  > trang của nhà tuyển dụng á bạn check rồi báo tôi nhé , lên plan về trường hợp thầy tôi nói
- Phần AI hỗ trợ: Lên kế hoạch thêm tìm nhanh, sắp xếp, lọc khoảng ngày nộp và từ chối hàng loạt hồ sơ chưa phù hợp.
- Kiểm chứng của sinh viên: Chốt đúng danh sách yêu cầu của giảng viên hướng dẫn; đối chiếu thay đổi tại commit `8f798b8`.

### 07. Tài liệu giải thích luồng mô hình AI
- Thời gian & công cụ: `12/12/2026, 12:51:12` ; Antigravity (`gemini-4-neon`) ; phiên `fbd72229`, bước `867`.
- Prompt gốc:
  > bạn soạn ra 1 file docx thật chi tiết chỉ riêng cái AI thôi , cái quy trình chạy bạn phải ghi đơn giản dễ hỉu thôi hỉu k
  >
  > cái docx sẽ chi tiết luồng luôn và kiểu tại vì tôi báo cáo với thầy và thầy sẽ hỏi rất kĩ nên là tôi cần 1 file docx chỉ tôi riêng về mô hình AI của dự án là CV và JD và train của best_cvjd_model dk
- Phần AI hỗ trợ: Soạn tài liệu mô tả đầu vào CV - JD, bước huấn luyện và bước suy luận của `best_cvjd_model`.
- Kiểm chứng của sinh viên: Yêu cầu trình bày thẳng theo luồng chạy để tự nắm và trả lời vấn đáp; đối chiếu với notebook huấn luyện.

### 08. Kiểm tra ý nghĩa 18 đặc trưng và đầu mạng phân loại
- Thời gian & công cụ: `24/12/2026, 14:35:52` ; Codex (`gpt-6.3-astra`) ; phiên `01a28d81`, lượt `01a2a6fa`.
- Prompt gốc:
  > 18 cái đặc trưng là sao ? và cái mạng phân loại này thật sự như nào, và làm sao để biết và AI ra đúng như v
- Phần AI hỗ trợ: Giải thích từng chỉ số trong 18 đặc trưng cấu trúc và các lớp trong `_BGEM3HybridHead`.
- Kiểm chứng của sinh viên: Đối chiếu công thức trong `fit_scorer.py:865-884` với sổ tay Colab và bảng kiểm thử 100 mẫu.

### 09. Soạn báo cáo tiến độ tuần 10 - 15
- Thời gian & công cụ: `25/12/2026, 19:04:24` ; Codex (`gpt-6.2-sol`) ; phiên `01a2ad14`, lượt `01a2ad16`.
- Prompt gốc:
  > làm tới tuần 15 luôn nhé hoàn chỉnh đi
- Phần AI hỗ trợ: Tổng hợp nội dung 6 bản báo cáo tuần dựa trên mã nguồn và kết quả kiểm thử.
- Kiểm chứng của sinh viên: Yêu cầu viết ngắn, bỏ phần lặp với tuần 1 - 9 và đối chiếu tên tệp thực tế.

### 10. Chụp ảnh giao diện thực tế
- Thời gian & công cụ: `25/12/2026, 19:22:59` ; Codex (`gpt-6.2-sol`) ; phiên `01a2ad14`, lượt `01a2ad27`.
- Prompt gốc:
  > cac1 phần lm á , bạn lưu ý chụp uxui của phần đó luôn hỉu k
- Phần AI hỗ trợ: Chạy máy chủ local, đăng nhập bằng tài khoản mẫu và chụp màn hình các luồng chức năng.
- Kiểm chứng của sinh viên: Kiểm tra ảnh chụp từ ứng dụng đang chạy thật trên dữ liệu MongoDB.

### 11. Đối chiếu bảng Metric với mã nguồn
- Thời gian & công cụ: `26/12/2026, 16:09:43` ; Codex (`gpt-6.2-sol`) ; phiên `01a2ad14`, lượt `01a2b19c`.
- Prompt gốc:
  > là sao b check kĩ lại giúp ti6 nhé thật chi tiết và check source ý chuẩn ko á ,hỉu k
- Phần AI hỗ trợ: Rà từng chỉ số trong bảng Metric với mã nguồn, notebook và tệp Excel 100 mẫu.
- Kiểm chứng của sinh viên: Tách riêng số liệu đã đo được trong notebook với các mục web chưa có bộ test tự động.

### 12. Đưa bản cam kết về đúng biểu mẫu học phần
- Thời gian & công cụ: `26/12/2026, 20:05:13` ; Codex (`gpt-6.2-sol`) ; phiên `01a2ad14`, lượt `01a2b274`.
- Prompt gốc:
  > ý là bạn làm ko chuẩn theo cái file gốc á check lại , sai form lun
  >
  > dùng laị form của nhóm EAKA lun
- Phần AI hỗ trợ: Chuyển nội dung cam kết và các bảng metric sang đúng biểu mẫu Mẫu 4B.
- Kiểm chứng của sinh viên: Rà lại để giữ khớp các KPI giữa bản Mục tiêu, bản Phạm vi và bản Cam kết.

### 13. Tổng hợp nhật ký AI và chuẩn hóa bộ SRS/SDD khớp mã nguồn
- Thời gian & công cụ: `26/12/2026, 20:39:58` (Codex `gpt-6.2-sol`, phiên `01a2ad14`, lượt `01a2b294`) và `28 - 29/12/2026` (Antigravity, phiên `d8d09e8a`).
- Prompt gốc:
  > bạn giúp tôi check dc ko và dể8 tôi nộp , với lại bạn giúp tôi nhé
  >
  > SRS/SDD: phân tích nghiệp vụ, đặc tả yêu cầu, thiết kế: SRS có yêu cầu chức năng và phi chức năng; SDD có kiến trúc, cơ sở dữ liệu, luồng xử lý chính; đề tài web bổ sung sơ đồ API; sơ đồ phải khớp mã nguồn thật, không lấy sơ đồ mẫu sửa tên.
- Phần AI hỗ trợ: Trích xuất lịch sử prompt; kiểm toán 33 Route Handlers, 11 bộ sưu tập MongoDB và dịch vụ AI để dựng bộ sơ đồ UML 2.5 đơn sắc, lược đồ `dbdiagram.io` và thư mục `docs/`.
- Kiểm chứng của sinh viên: Yêu cầu bỏ màu mè, rút gọn câu chữ không mang giọng AI, dùng `dbdiagram.io` cho CSDL và đối chiếu lại theo cấu trúc mẫu `docs/` của lớp.
