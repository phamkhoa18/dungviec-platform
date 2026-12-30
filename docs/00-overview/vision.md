# Mục tiêu và phạm vi đề tài

> Mục đích: Tóm tắt bài toán, mục tiêu định lượng, phạm vi và bộ chỉ số nghiệm thu của đề tài `391`.
> Nguồn: Báo cáo tính thực tiễn & mục tiêu đề tài, Bản cam kết sản phẩm & metric, `ai-service/models/best_cvjd_model/config.json`.
> Rà soát lần cuối: 2026-12-29

## Bài toán giải quyết

Nhân sự tại các doanh nghiệp nhỏ và vừa thường lọc CV thủ công bằng cách mở từng tệp `.pdf`/`.docx`, dễ sót hồ sơ khi tin tuyển dụng viết tiếng Việt còn CV viết tiếng Anh (hoặc ngược lại) và khi tệp CV trình bày hai cột hay xuất dưới dạng ảnh scan. Hệ thống Đúng Việc giải quyết ba việc trên cùng một luồng chạy cục bộ:
- Đọc văn bản đúng thứ tự cột từ PDF 1 - 2 cột, trang PDF ảnh scan (OCR Việt - Anh) và tệp `.docx`.
- Chấm điểm độ phù hợp CV - JD song ngữ (`2 x 1.024 = 2.048` tokens) bằng `BAAI/bge-m3` kết hợp 18 đặc trưng cấu trúc và từ điển 182 kỹ năng, không gửi dữ liệu cá nhân ra API LLM bên ngoài.
- Hỗ trợ nhà tuyển dụng xếp hạng, lọc, xem CV PDF gốc, từ chối hàng loạt hồ sơ điểm thấp và đặt lịch phỏng vấn; hỗ trợ ứng viên nộp đơn và theo dõi tiến trình 5 bước (ẩn điểm AI khỏi ứng viên).

## Tám mục tiêu kiểm chứng được

1. Xây dựng web cho 2 vai trò `candidate` và `hr`, xác thực doanh nghiệp bằng Mã số thuế qua VietQR khi đăng ký HR và tách dữ liệu theo từng công ty.
2. Đọc tệp CV `.pdf`/`.docx` tối đa `5,0 MB` (1 cột, 2 cột, ảnh scan Việt - Anh) và nhận diện kỹ năng từ `skills_taxonomy.json` (182 kỹ năng, 706 bí danh).
3. Chia lại bộ dữ liệu ghép cặp CV - JD theo đồ thị lưỡng phân không giao thực thể (`0%` trùng CV và `0%` trùng JD giữa `4.438` mẫu Train, `608` mẫu Val, `927` mẫu Test).
4. Huấn luyện đầu mạng `_BGEM3HybridHead` chạy cục bộ đạt Accuracy `>= 70%` và `NDCG@5 >= 0,85` trên tập Test độc lập.
5. Xếp hạng ứng viên thang `0..100` theo 3 nhãn `Good Fit` (`>= 70`), `Potential Fit` (`50..69`), `No Fit` (`< 50`), chỉ rõ kỹ năng khớp/thiếu, nhận xét tiếng Việt và mở xem trực tiếp tệp PDF gốc.
6. Cung cấp cho HR các chức năng đăng/sửa/nhân bản/lưu trữ tin, lọc và sắp xếp ứng viên, so sánh 2 - 3 hồ sơ, bảng Kanban, từ chối hàng loạt có bước xem trước `dryRun`, lịch phỏng vấn xuất `.ics`, xuất CSV 15 cột và trang KPI tổng quan.
7. Cung cấp cho ứng viên chức năng tìm việc, quản lý hồ sơ năng lực và nhiều CV, nộp đơn chống trùng, rút đơn, phản hồi lịch phỏng vấn và ẩn điểm AI cùng ghi chú HR.
8. Kiểm thử trên 200 tệp CV thực tế thuộc 10 nhóm ngành (gồm 15 tệp scan) và bảo toàn đơn ở trạng thái `pending_evaluation` khi dịch vụ AI tạm ngắt.

## Ngoài phạm vi

- Không gọi API LLM thương mại trả phí và không để AI tự động loại hồ sơ khi chưa có thao tác của HR.
- Không làm trình thiết kế mẫu CV trực tuyến, phòng gọi video phỏng vấn, cổng thanh toán/gói tín dụng, ứng dụng di động riêng hay cổng quản trị viên (`admin`) kiểm duyệt toàn sàn.

## Chỉ số cam kết và kết quả hiện tại

| Chỉ số | Ngưỡng cam kết | Kết quả đo thực tế | Nguồn đối chiếu |
|---|---|---|---|
| Thời gian phản hồi các trang chính | `<= 2,5 giây` | SSR `/` `306 ms`, `/viec-lam` `283 ms`, khung trang HR/UV + API đầu `~210 ms` | `05-process/testing.md` |
| Độ trễ API đọc (`p95`) | `<= 500 ms` | Nhóm `hr-queries.ts` đạt `259,9 - 472,8 ms` (3 API còn dùng `readDb()` đạt `p50 < 330 ms`, `p95 = 672 - 882 ms` trên `next dev`) | `05-process/testing.md` |
| Phân tích tĩnh & quét bí mật | `0` lỗi build/lint, trùng lặp `<= 3%`, `0` lộ secret | `tsc` 0 lỗi; `ESLint` 167 tệp 0 lỗi; `Ruff` Python 0 lỗi; `jscpd` trùng lặp `0,30%`; `Gitleaks` 37 commit & worktree 0 phát hiện | `05-process/quality-report.md` |
| Tốc độ đọc CV văn bản / OCR scan | `<= 1,0s/CV`; scan `<= 5,0s/trang` | Trung bình `0,23s/CV`; OCR `0,8 - 1,5s/trang`, đọc được `15/15` tệp scan | `layout_engine.py` |
| Độ chính xác trên 927 mẫu Test độc lập | Accuracy `>= 70%`, Macro-F1 `>= 0,70` | Accuracy `72,71%`, Balanced Acc `72,20%`, Macro-F1 `0,7220` (`0%` rò rỉ CV/JD) | `config.json` |
| Bộ 100 mẫu đối chứng phân tầng | `>= 75%` đúng nhãn | `77/100` mẫu đúng (`77,00%`) | `ketqua/extracted/test_100_samples_evaluation.xlsx` |
| Chất lượng xếp hạng theo 90 JD | `NDCG@5 >= 0,85`, `Recall@5 >= 80%` | `NDCG@5 = 0,9192`, `NDCG@10 = 0,9302`, `Recall@5 = 89,05%` | `config.json` |
