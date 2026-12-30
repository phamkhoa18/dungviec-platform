# Khảo sát giải pháp và dữ liệu tham chiếu

> Mục đích: Ghi nhận bảng đối chiếu các nền tảng tuyển dụng hiện có tại Việt Nam và đặc điểm bộ dữ liệu huấn luyện đã kiểm tra khi thiết kế hệ thống.
> Nguồn: Báo cáo tính thực tiễn và mục tiêu đề tài, `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`, `ai-service/models/best_cvjd_model/config.json`.
> Rà soát lần cuối: 2026-12-29

## 1. Đối chiếu với các nhóm giải pháp hiện có

| Giải pháp | Đọc CV 2 cột và bản scan | So khớp CV - JD và giải thích | Quyền chủ động dữ liệu và chi phí |
|---|---|---|---|
| TopCV | Đọc tốt CV tạo theo mẫu nội bộ của sàn; tệp tải từ ngoài lên chủ yếu hiển thị PDF. | Lọc theo tiêu chí cứng; không công khai công thức điểm hay danh sách kỹ năng thiếu theo từng tin. | Nền tảng đóng; tính năng lọc nâng cao nằm trong gói trả phí cho doanh nghiệp. |
| ITviec | Chủ yếu hiển thị tệp PDF gốc để nhân sự đọc thủ công. | Lọc theo thẻ kỹ năng tiếng Anh gắn trên tin; đối chiếu chi tiết do nhân sự tự làm. | Tập trung mảng CNTT, chi phí hướng tới công ty có ngân sách tuyển dụng riêng. |
| VietnamWorks, CareerViet | Phù hợp với hồ sơ nhập trực tiếp trên web; ít xử lý bố cục tệp thiết kế tự do hoặc bản scan. | Lọc theo từ khóa và nhóm ngành; chưa đối chiếu ngữ nghĩa song ngữ Việt - Anh trên tệp tự do. | Quy trình phù hợp hơn với doanh nghiệp vừa và lớn. |
| Lọc từ khóa cũ hoặc gọi API LLM đám mây | Bộ tách chữ đơn giản dễ trộn dòng ở PDF 2 cột; OCR thường phải nối dịch vụ ngoài. | Từ khóa thuần túy bỏ sót từ đồng nghĩa; gọi LLM đám mây hiểu ngữ cảnh nhưng điểm dễ dao động giữa các lần chạy. | Gửi CV có họ tên, SĐT, email ra máy chủ bên thứ ba phát sinh rủi ro riêng tư và tốn phí theo lượt. |
| Đúng Việc (đề tài `391`) | Tách bố cục 1 - 2 cột bằng tọa độ PyMuPDF, tích hợp OCR Việt - Anh (`Tesseract` + `RapidOCR`) và đọc `.docx` có bảng/khung chữ. | Dùng `BAAI/bge-m3` (`2.048` tokens) cho 4 cặp ngôn ngữ Việt - Anh kết hợp 18 đặc trưng cấu trúc và đối sánh kỹ năng 3 lớp; liệt kê kỹ năng khớp/thiếu. | Dịch vụ Python và trọng số tự huấn luyện chạy cục bộ; AI chỉ xếp hạng gợi ý để HR tự quyết định. |

## 2. Khảo sát dữ liệu thực tế dùng trong đề tài

| Nguồn dữ liệu | Số liệu kiểm tra thực tế | Tác động tới thiết kế kỹ thuật |
|---|---|---|
| `cnamuangtoun/resume-job-description-fit` (Hugging Face, 2024) - độ dài văn bản | Độ dài trung vị CV là `618` từ (phân vị 90 là `1.153` từ); JD trung bình `308 - 328` từ. | Bác bỏ các mô hình giới hạn `512` tokens (như DistilBERT ở Báo cáo 3 chỉ đạt Accuracy `44,86%`); chọn `BAAI/bge-m3` với `1.024` tokens mỗi bên (`2.048` tokens/cặp). |
| `cnamuangtoun/resume-job-description-fit` - kiểm toán trùng lặp thực thể | `8.000` dòng gốc (`6.241` train, `1.759` test) chỉ ghép từ `643` CV duy nhất và `351` JD duy nhất; `476/477` CV ở tập test gốc (`99,79%`) đã nằm trong tập train. | Không dùng phép chia train/test gốc; viết thuật toán tách thành phần liên thông đồ thị lưỡng phân kết hợp dữ liệu song ngữ thành `4.438` Train / `608` Val / `927` Test với `0%` trùng CV và `0%` trùng JD. |
| `dataset_200_cv_pdfs/` (thu thập cho kiểm thử hệ thống) | `200` tệp CV PDF thuộc 10 nhóm ngành (CNTT, Dữ liệu, Thiết kế, Marketing, Kinh doanh, Kế toán, Nhân sự, Logistics, Xây dựng, Giáo dục), gồm nhiều mẫu Canva/TopCV 2 cột và `15` tệp PDF ảnh scan. | Thiết kế hàm `_find_column_split` chống trộn cột và kiểm tra chất lượng chữ từng trang (`>= 60` ký tự chữ-số, lỗi `<= 5%`) để tự kích hoạt OCR trên 15 tệp scan. |

## 3. Ngoài phạm vi khảo sát

Dự án không khảo sát bảng giá gói dịch vụ tuyển dụng thương mại, không tích hợp hóa đơn điện tử/cổng thanh toán và chưa đánh giá pháp lý về thời hạn lưu trữ/ẩn danh hóa dữ liệu cá nhân (ghi nhận là hướng mở ở `02-product/roadmap.md`).
