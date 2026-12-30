# Vấn đề còn mở và khác biệt đã ghi nhận

> Mục đích: Ghi lại các điểm lệch giữa tài liệu cũ với mã nguồn, các bản vá đã áp dụng và các hạn chế kỹ thuật chưa xử lý trong phạm vi hiện tại.
> Nguồn: Kiểm tra chéo toàn bộ `web/src/**`, `ai-service/**`, `database/*` và kết quả đo kiểm ngày 28/12/2026.
> Rà soát lần cuối: 2026-12-29

## Đã xử lý trong đợt rà soát tài liệu

| Mục | Tệp ảnh hưởng | Kết quả xử lý |
|---|---|---|
| ~~Nhánh JSON `file_base64` của `POST /api/cv-profiles` trước đây thiếu kiểm tra đuôi tệp và giới hạn 5 MB.~~ | `web/src/app/api/cv-profiles/route.ts` | Đã dùng chung `validateCvFile` (`.pdf`/`.docx`, `> 0 B`, `<= 5 MB`) cho cả multipart và `file_base64`; giới hạn `raw_text <= 100.000` ký tự. |
| ~~`store.ts` có khóa dự phòng cứng và so sánh chữ ký phiên bằng `!==`; cookie thiếu cờ `secure`.~~ | `web/src/lib/db/store.ts`, `server-auth.ts` | Đã chuyển sang `getSessionSecret()` (bắt buộc `JWT_SECRET >= 16` ký tự ở production), dùng `crypto.timingSafeEqual` và bật `secure` khi `NODE_ENV === "production"`. |
| ~~`GET /api/ai/status` mở công khai số lượng bản ghi của 11 bộ sưu tập.~~ | `web/src/app/api/ai/status/route.ts` | Đã yêu cầu đăng nhập (`401`) và vai trò `hr` (`403`). |
| ~~Tài liệu cũ ghi 34 API route (có `/autofill-pool`), kéo thả Kanban và lọc khoảng lương.~~ | `README.md`, `docs/02-product/roadmap.md` | Đã cập nhật đúng theo code thật: 33 tệp `route.ts`, Kanban 6 cột dùng để xem và mở khung 360 độ 4 tab, `/viec-lam` lọc kinh nghiệm + sắp xếp lương. |

## Các điểm còn mở trong mã nguồn hiện tại

| Vấn đề / câu hỏi | Tệp liên quan | Hiện trạng trong code |
|---|---|---|
| Băm mật khẩu đang dùng salt tĩnh `"dv_bcrypt_salt_2026"` với tiền tố `"$2b$10$"`. | `web/src/lib/db/store.ts:59-70` | Giữ nguyên để không làm hỏng 219 tài khoản mẫu đã seed trong `mongodb_collections.json`. Khi triển khai thực tế cần đổi sang salt ngẫu nhiên mỗi tài khoản hoặc `argon2`. |
| Đổi mật khẩu tại `PUT /api/auth/me` chưa yêu cầu nhập mật khẩu hiện tại, và đăng xuất không thu hồi token cũ trước hạn 7 ngày. | `web/src/app/api/auth/me/route.ts`, `store.ts:102-135` | Do dùng stateless cookie không có bảng `sessions` trên máy chủ. |
| Chưa có giới hạn tần suất (rate limit) trên `/api/auth/login` và `/api/auth/register`; trang `/tai-khoan-demo` mở công khai. | `web/src/app/api/auth/*`, `app/tai-khoan-demo/page.tsx` | Hiện mới giới hạn cooldown 60 giây và 5 lần thử cho luồng OTP. Trang `/tai-khoan-demo` để mở phục vụ hội đồng chấm thử nghiệm. |
| Ba API đọc (`/api/notifications`, `/api/interviews`, `/api/jobs?q=`) vẫn gọi `readDb()` nạp toàn bộ 11 bộ sưu tập. | `web/src/app/api/{notifications,interviews,jobs}/route.ts` | Khi đo trên `next dev`, `p50 < 330 ms` nhưng `p95` ở mức `672 - 882 ms` và gây xếp hàng khi bắn 50 kết nối đồng thời (`0/500` lỗi). Cần chuyển sang truy vấn trực tiếp giống `hr-queries.ts`. |
| Hàm `structure_cv()` tách từng mục học vấn/kinh nghiệm trong `cv_structurer.py` không được gọi ở luồng tải CV trực tiếp. | `ai-service/services/cv_structurer.py`, `web/src/lib/profile/cv-record.ts:21-51` | Luồng `parse-cv` chỉ dùng `SkillTaxonomy` và hàm tính tháng kinh nghiệm; `cv_profiles.parsed_data` lưu `null` để giữ tốc độ đọc `0,23s/CV`. |
| Hai tệp `database/schema_mongodb_baocao2.js` và `schema_postgres_baocao2.sql` chỉ có 6 bảng cũ. | `database/` | Không có mã nào gọi hai tệp này lúc chạy; lược đồ thực tế gồm 11 bộ sưu tập + `_system` định nghĩa tại `mongo-client.ts` và `docs/03-technical/schema.dbml`. |
| Chưa có thư mục unit test tự động, `Dockerfile` hoặc workflow GitHub Actions. | `web/`, `ai-service/`, `docs/05-process/quality-report.md` | Đã chuẩn hóa kiểm tra tĩnh `tsc`, `ESLint`, `Ruff`, `Bandit`, `jscpd` và `Gitleaks` đạt 0 lỗi; bộ unit test tự động và GitHub Actions được lập kế hoạch trong danh mục nợ kỹ thuật `TD-04`. |
