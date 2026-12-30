# ADR-0006: Hòa trộn 22% đầu mạng BAAI/bge-m3 với 78% tín hiệu cấu trúc

- Ngày: 2026-12 (đối chiếu `ai-service/services/fit_scorer.py:892-960` và `TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb`)
- Trạng thái: Đã áp dụng

## Bối cảnh

- Trên tập Test độc lập 927 mẫu (`0%` trùng CV/JD), DistilBERT 512-token chỉ đạt Accuracy `44,86%`, còn `BAAI/bge-m3` Zero-Shot Cosine đạt `48,22%`.
- Ngay cả sau khi huấn luyện đầu mạng `_BGEM3HybridHead` (Accuracy `72,71%`), xác suất mạng nơ-ron đơn thuần đôi khi vẫn cho điểm trung bình đối với CV trái ngành có văn phong gần giống mô tả công việc.

## Quyết định

Kết hợp `22%` điểm đầu ra `nn_score` của `_BGEM3HybridHead` (`2.048` tokens + 18 đặc trưng cấu trúc) với `78%` điểm cấu trúc `struct_s` (đối sánh kỹ năng 3 lớp, năm kinh nghiệm, từ vựng). Nếu JD có kỹ năng cứng rời rạc mà CV khớp `0` kỹ năng và `0` điểm thành phần, hệ thống bỏ qua `nn_score` và khóa điểm trong `3,5 - 21` (`No Fit`). Ba xác suất trả về cho UI được tổng hợp ngược từ điểm mục tiêu `target_s` để khớp công thức `S = 100 * (P_good + 0.5 * P_pot)`.

## Hệ quả

- Vừa xử lý được ngữ nghĩa song ngữ Việt - Anh trên văn bản dài, vừa chặn được hồ sơ trái ngành thiếu toàn bộ kỹ năng cứng bắt buộc.
- Ba giá trị xác suất lưu trong `ai_evaluations` là xác suất đã hiệu chỉnh theo điểm hòa trộn, không phải vector `softmax` thô ban đầu của mạng PyTorch.

## Phương án đã cân nhắc

- Dùng DistilBERT 512-token (đã thử ở Báo cáo tuần 3): cắt cụt CV dài và không hỗ trợ tiếng Việt.
- Chỉ lấy trực tiếp `softmax` của `_BGEM3HybridHead` không qua tầng luật kỹ năng cứng: khó giải thích khi hồ sơ thiếu toàn bộ kỹ năng bắt buộc nhưng vẫn đạt trên 50 điểm.
