# Đặc tả Use Case và tiêu chí chấp nhận

> Mục đích: Đặc tả 10 nhóm Use Case (`UC-01` đến `UC-10`) theo sơ đồ UML 2.5 kèm các tiêu chí chấp nhận `AC-nn.n` đối chiếu trực tiếp tới mã nguồn.
> Nguồn: Báo cáo phạm vi đề tài, `docs/01-business/business-rules.md`, `web/src/app/api/**`, `ai-service/services/**`.
> Rà soát lần cuối: 2026-12-29

## Quy ước đọc tiêu chí chấp nhận

- Hệ thống giữ đúng 10 nhóm `UC-01` đến `UC-10` đã đăng ký từ đầu kỳ; mỗi tiêu chí mang mã `AC-<nhóm>.<số>` và gắn nhãn `(success)`, `(error)` hoặc `(boundary)`.
- Hai tiến trình AI (`UC-07` đọc CV/OCR và `UC-08` chấm điểm CV - JD) thuộc bên trong ranh giới hệ thống nên nối với các Use Case người dùng qua quan hệ `«include»` và `«extend»`.

![Hình 3.2. Sơ đồ Use Case tổng quát của hệ thống Đúng Việc](../03-technical/diagrams/H3_2_use_case.png)

## UC-01. Đăng ký, đăng nhập và khôi phục mật khẩu

Tác nhân: Khách, Ứng viên, Nhà tuyển dụng; hệ thống ngoài: `VietQR API`, `Máy chủ SMTP`.

- <a id="ac-01-1"></a>`AC-01.1` (success) Với email chưa tồn tại và mật khẩu từ 6 ký tự, khi đăng ký vai trò `candidate`, hệ thống tạo bản ghi `users` (`role = "candidate"`) và đặt cookie `dv_token`. Nguồn: `web/src/app/api/auth/register/route.ts:24-135`.
- <a id="ac-01-2"></a>`AC-01.2` (success) Với Mã số thuế 10 hoặc 13 chữ số có trạng thái đang hoạt động trên VietQR và chưa tồn tại trong `companies`, khi đăng ký vai trò `hr`, hệ thống tạo `users` (`role = "hr"`) và `companies` (`verified = true`) với tên và địa chỉ lấy từ VietQR. Nguồn: `register/route.ts:52-118`, `lib/services/tax-lookup.ts`.
- <a id="ac-01-3"></a>`AC-01.3` (error) Khi đăng ký bằng email đã có hoặc MST đã tồn tại, API trả `409` (`DUPLICATE_TAX_CODE` cho MST); MST ngừng hoạt động trả `422`; VietQR lỗi kết nối trả `503`. Nguồn: `register/route.ts:45-85`.
- <a id="ac-01-4"></a>`AC-01.4` (success / error) Khi đăng nhập đúng email, mật khẩu `scrypt` và đúng tab vai trò, API cấp cookie `dv_token` hạn 7 ngày; sai mật khẩu trả `401`; dùng tài khoản `candidate` đăng nhập ở tab `hr` (hoặc ngược lại) trả `403`. Gọi `POST /api/auth/logout` xóa cookie. Nguồn: `app/api/auth/login/route.ts:18-48`, `logout/route.ts`.
- <a id="ac-01-5"></a>`AC-01.5` (success / boundary) Khi yêu cầu quên mật khẩu, hệ thống gửi OTP 6 số qua SMTP rồi lưu `otp_hash` hạn 10 phút (email không tồn tại vẫn trả `200` trung tính; gửi lại trước 60 giây trả `429`; lỗi SMTP trả `502` và không lưu bản ghi). Nguồn: `app/api/auth/forgot-password/route.ts`, `lib/auth/password-reset.ts:8-95`.
- <a id="ac-01-6"></a>`AC-01.6` (boundary / error) Nhập đúng OTP khi số lần thử `< 5` trả `reset_token` 64 hex hạn 10 phút để đổi mật khẩu mới và hủy các mã cũ; lần nhập sai thứ 5 đốt mã và trả `429`. Nguồn: `verify-reset-otp/route.ts`, `reset-password/route.ts`.
- <a id="ac-01-7"></a>`AC-01.7` (success) Người dùng đã đăng nhập gọi `PUT /api/auth/me` với họ tên `2..100` ký tự, SĐT khớp `^(\+84|0)\d{9,10}$`, ảnh đại diện hợp lệ hoặc mật khẩu mới `>= 6` ký tự thì cập nhật `users`, xóa tệp avatar cũ và cấp lại cookie. Nguồn: `app/api/auth/me/route.ts:32-110`.
- <a id="ac-01-8"></a>`AC-01.8` (success) Trang `/tai-khoan-demo` liệt kê tài khoản mẫu từ MongoDB và cho phép tìm kiếm, đăng nhập thử bằng mật khẩu mẫu `123456`. Nguồn: `app/tai-khoan-demo/page.tsx`.

## UC-02. Quản lý hồ sơ doanh nghiệp

Tác nhân: Nhà tuyển dụng (`hr`).

- <a id="ac-02-1"></a>`AC-02.1` (success / boundary) Khi HR gọi `PUT /api/companies`, hệ thống lưu quy mô, ngành nghề, giới thiệu, phúc lợi (`<= 12` mục), website và mạng xã hội (`http/https`); nếu `company.verified === true` thì bỏ qua mọi thay đổi trên `company_name` và `address`. Nguồn: `app/api/companies/route.ts:55-108`.
- <a id="ac-02-2"></a>`AC-02.2` (success / error) Khi tải ảnh `avatar`, `company_logo` hoặc `company_cover` qua `POST /api/media/upload`, hệ thống kiểm tra magic bytes `JPG/PNG/WebP` (`<= 10 MB`, `<= 64 MP`), xoay EXIF, nén WebP mục tiêu `180 KB` / `420 KB` và xóa tệp cũ; tệp SVG/GIF hoặc giả đuôi trả `400`; `candidate` tải `company_*` trả `403`. Nguồn: `app/api/media/upload/route.ts`, `lib/files/{media-specs,image-optimizer}.ts`.

## UC-03. Quản lý tin tuyển dụng

Tác nhân: Nhà tuyển dụng (`hr`), bao gồm `UC-08` khi chấm lại hồ sơ.

- <a id="ac-03-1"></a>`AC-03.1` (success / error) Khi tạo tin `active`, `parseJobInput` bắt buộc tiêu đề `>= 3` ký tự, tỉnh/thành, mô tả `>= 20` ký tự, `1..25` kỹ năng, `deadline >= hôm nay` (`UTC+7`) và `salary_min <= salary_max`, sau đó sinh `slug` và `jd_hash`; thiếu điều kiện trả `400`. Tin `draft` chỉ bắt buộc tiêu đề. Nguồn: `lib/hr/job-input.ts`, `app/api/jobs/route.ts`.
- <a id="ac-03-2"></a>`AC-03.2` (success) Khi HR sửa mô tả hoặc kỹ năng của tin làm đổi `jd_hash`, API trả `jd_changed: true` và số đơn chưa rút có điểm cũ (`stale_count`). Nguồn: `app/api/jobs/[id]/route.ts:52-118`.
- <a id="ac-03-3"></a>`AC-03.3` (success) Nhân bản tin qua `POST /api/jobs/[id]/duplicate` tạo bản nháp `"<title> (Bản sao)"`, `view_count = 0`; nếu hạn nộp gốc đã qua thì đặt hạn mới bằng hôm nay cộng 30 ngày. Nguồn: `app/api/jobs/[id]/duplicate/route.ts`.
- <a id="ac-03-4"></a>`AC-03.4` (boundary) Khi đọc danh sách tin hoặc nộp đơn, `enforceJobDeadlines()` tự chuyển các tin `active` có `deadline < hôm nay` sang `closed`. Nguồn: `lib/db/store.ts:1084-1128`.
- <a id="ac-03-5"></a>`AC-03.5` (boundary) Gọi `DELETE /api/jobs/[id]` trên tin chưa có đơn sẽ xóa bản ghi (`archived: false`); nếu tin đã có đơn thì chuyển sang `status = "archived"` (`archived: true`). Nguồn: `app/api/jobs/[id]/route.ts:124-156`.
- <a id="ac-03-6"></a>`AC-03.6` (success) Gọi `POST /api/jobs/[id]/rescore-all` (`onlyStale = true`) chấm lại tuần tự các đơn chưa rút bị thiếu điểm, đang `pending_evaluation` hoặc khác `jd_hash` và trả `{ rescored, failed }`. Nguồn: `app/api/jobs/[id]/rescore-all/route.ts`.

## UC-04. Tìm kiếm, lọc và xem chi tiết việc làm

Tác nhân: Khách, Ứng viên.

- <a id="ac-04-1"></a>`AC-04.1` (success) Trang `/viec-lam` chỉ nạp các tin `active` còn hạn (`isPubliclyOpen`), lọc theo từ khóa bỏ dấu, tỉnh/thành (`Toàn quốc`/`Remote`), ngành nghề, hình thức làm việc, kinh nghiệm, sắp xếp mới nhất hoặc lương cao nhất và phân trang 12 tin/trang. Nguồn: `lib/jobs/public-jobs.ts:132`, `components/job/jobs-explorer.tsx`.
- <a id="ac-04-2"></a>`AC-04.2` (success / error) Mở `/viec-lam/[slug]` của tin `active` hiển thị thông tin chi tiết, 3 tin cùng nhóm ngành và tăng `view_count` qua `POST /api/jobs/[id]/view`; người dùng ngoài mở tin `draft` hoặc `archived` nhận `404`. Nguồn: `app/viec-lam/[slug]/page.tsx`, `app/api/jobs/[id]/route.ts:24-45`.

## UC-05. Quản lý hồ sơ cá nhân và tệp CV

Tác nhân: Ứng viên (`candidate`), bao gồm `UC-07` khi tải hoặc đọc lại CV.

- <a id="ac-05-1"></a>`AC-05.1` (success) Gọi `PUT /api/candidate-profile` lưu các trường thông tin cá nhân, kỹ năng, học vấn, kinh nghiệm, dự án, chứng chỉ, ngoại ngữ vào `candidate_profiles` (`user_id` unique) và đánh dấu `field_sources[f] = "manual"`. Nguồn: `lib/profile/profile-server.ts:169-235`.
- <a id="ac-05-2"></a>`AC-05.2` (success) Tải tệp `.pdf`/`.docx` `<= 5 MB` lên `POST /api/cv-profiles` (multipart hoặc JSON `file_base64`) sẽ gọi dịch vụ AI đọc văn bản trước, sau đó lưu tệp vào `web/storage/cvs/` và tạo bản ghi `cv_profiles` (CV đầu tiên đặt `is_default = true`). Nguồn: `app/api/cv-profiles/route.ts`.
- <a id="ac-05-3"></a>`AC-05.3` (error) Tệp rỗng `0 B`, lớn hơn `5 MB`, khác đuôi `.pdf`/`.docx`, `raw_text > 100.000` ký tự hoặc PDF/DOCX hỏng cấu trúc bị từ chối với `400` trước khi ghi đĩa. Nguồn: `app/api/cv-profiles/route.ts`, `ai-service/services/cv_parser.py:25-37`.
- <a id="ac-05-4"></a>`AC-05.4` (boundary) Xóa CV chưa gắn với đơn nào sẽ xóa tệp trên đĩa và bản ghi; xóa CV đã dùng nộp đơn chỉ đặt `archived = true` và chuyển `is_default` sang CV còn lại. Nguồn: `app/api/cv-profiles/route.ts:160-205`.
- <a id="ac-05-5"></a>`AC-05.5` (error / success) `GET /api/files/cv/[id]` chỉ trả luồng tệp cho chủ sở hữu CV hoặc HR sở hữu tin có đơn dùng CV đó; tài khoản khác nhận `403`, chưa đăng nhập nhận `401`. Nguồn: `app/api/files/cv/[id]/route.ts`, `hr-queries.ts:929-965`.

## UC-06. Nộp đơn ứng tuyển và theo dõi tiến trình

Tác nhân: Ứng viên (`candidate`), bao gồm `UC-08`, mở rộng `UC-07` khi đính kèm tệp CV mới.

- <a id="ac-06-1"></a>`AC-06.1` (success) Khi ứng viên nộp đơn vào tin `active` còn hạn, máy chủ lưu `applications` (`status = "pending"`), nhúng `cv_snapshot`, tạo thông báo `application_new` cho HR xuống MongoDB rồi mới gọi `scoreApplication()`. Nguồn: `app/api/applications/route.ts:165-230`.
- <a id="ac-06-2"></a>`AC-06.2` (error) Nộp vào tin đã đóng/quá hạn trả `400`; nộp khi đã có đơn chưa rút ở cùng tin trả `409` (đồng thời bị chặn bởi partial unique index). Nguồn: `applications/route.ts:109-135`, `mongo-client.ts:107-125`.
- <a id="ac-06-3"></a>`AC-06.3` (boundary) Nếu cả HTTP `:8008` và `cli.py` đều lỗi khi chấm điểm lúc nộp đơn, API vẫn trả `200` nhận đơn và tạo `ai_evaluations` với `evaluation_status = "pending_evaluation"`, `match_score = 0`. Nguồn: `applications/route.ts:232-257`.
- <a id="ac-06-4"></a>`AC-06.4` (success) API `GET /api/applications` và `GET /api/applications/[id]` khi trả về cho ứng viên không chứa `ai_evaluation`, `rating`, `tags`, `rejection_reason`, ghi chú HR hay `interview.feedback`. Nguồn: `lib/hr/hr-queries.ts:518-541`.
- <a id="ac-06-5"></a>`AC-06.5` (success / error) Ứng viên rút đơn đang ở `pending`, `reviewing`, `interviewing` hoặc `offered` sẽ chuyển đơn sang `withdrawn`, hủy lịch phỏng vấn `scheduled` và cho phép nộp lại đơn mới về sau; rút đơn đã `accepted`/`rejected` trả `400`. Nguồn: `lib/recruitment/status.ts:107`, `hr-server.ts:93-158`.

## UC-07. Đọc CV đa định dạng, OCR và chuẩn hóa kỹ năng

Tác nhân: Tiến trình nội bộ `ai-service` (`POST /api/v1/parse-cv` / `cli.py parse-cv`).

- <a id="ac-07-1"></a>`AC-07.1` (success) Với trang PDF điện tử có `>= 60` ký tự chữ-số và lỗi `<= 5%`, `layout_engine.py` tách dòng qua PyMuPDF, quét khe trắng dọc (bỏ qua cột giả có `>= 50%` dòng ngày tháng) và ghép văn bản theo băng ngang, cột trái trước cột phải. Nguồn: `ai-service/services/layout_engine.py:129-270`.
- <a id="ac-07-2"></a>`AC-07.2` (boundary) Với trang PDF không đạt ngưỡng chữ, hệ thống render ảnh `120 - 250 DPI`, tiền xử lý OpenCV và chạy `Tesseract` (`vie+eng`, timeout `25s`), tự rơi sang `RapidOCR` nếu thiếu Tesseract hoặc đọc `< 5` dòng. Nếu tổng `raw_text < 30` ký tự thì đặt `ocr_required = true`. Nguồn: `layout_engine.py:354-538`, `cv_parser.py:68`.
- <a id="ac-07-3"></a>`AC-07.3` (success) Với tệp `.docx`, hệ thống đọc header, đoạn văn xen kẽ bảng (và quét XML `w:p` nếu `< 150` ký tự), sau đó dò kỹ năng cứng từ `skills_taxonomy.json` (182 kỹ năng, 706 bí danh). Nguồn: `layout_engine.py:617-692`, `entity_extractor.py:39-54`.

## UC-08. Chấm điểm độ phù hợp CV - JD song ngữ

Tác nhân: Tiến trình nội bộ `ai-service` (`POST /api/v1/evaluate-fit` / `cli.py evaluate-fit`).

- <a id="ac-08-1"></a>`AC-08.1` (success) Kỹ năng yêu cầu của JD được đối sánh qua 3 lớp: từ điển & từ đồng nghĩa song ngữ, tỷ lệ từ khóa lõi trên 28 đoạn CV, và tương đồng vector `BAAI/bge-m3` (`>= 0,71` khớp, `0,60..0,71` cộng điểm thành phần `0,45`); kỹ năng cứng rời rạc không khớp từ điển được xếp thẳng vào `missing_skills`. Nguồn: `ai-service/services/fit_scorer.py:616-703`.
- <a id="ac-08-2"></a>`AC-08.2` (success / boundary) Cặp văn bản CV (`<= 1.024` tokens) và JD (`<= 1.024` tokens) qua `BAAI/bge-m3` + 18 đặc trưng cấu trúc và đầu mạng `_BGEM3HybridHead`, hòa trộn `22%` mạng + `78%` cấu trúc ra điểm `S` (`>= 70` `Good Fit`, `50..69` `Potential Fit`, `< 50` `No Fit`); hồ sơ không khớp kỹ năng cứng rời rạc nào của JD bị khóa trong `3,5 - 21` điểm. Nguồn: `fit_scorer.py:776-960`.
- <a id="ac-08-3"></a>`AC-08.3` (boundary) Khi chấm lại đơn đã có kết quả, điểm cũ được đẩy vào `ai_evaluations.history` (giữ tối đa 10 mục). Nếu máy chưa tải backbone `BAAI/bge-m3`, mô-đun dùng vector không gian con từ trọng số head; nếu thiếu cả tệp `.pt` thì chạy `_predict_from_real_text`. Nguồn: `lib/hr/hr-server.ts:191-259`, `fit_scorer.py:729-772,972-1060`.

## UC-09. Sàng lọc, xếp hạng và xử lý hồ sơ ứng viên

Tác nhân: Nhà tuyển dụng (`hr`).

- <a id="ac-09-1"></a>`AC-09.1` (success) `GET /api/applications` lọc phân trang phía máy chủ (`<= 200` đơn/trang) theo tin, nhãn AI, trạng thái, khoảng ngày nộp, cờ chưa xem, từ khóa và 8 kiểu sắp xếp (mặc định `score_desc`); nút xóa bộ lọc trên giao diện giữ lại tin đang chọn. Nguồn: `lib/hr/hr-queries.ts`, `ung-vien-view.tsx`.
- <a id="ac-09-2"></a>`AC-09.2` (success / error) Lần đầu HR mở `GET /api/applications/[id]` tự ghi `viewed_by_hr_at` và thông báo cho ứng viên; HR xem được tệp PDF gốc, bấm chấm lại đơn lẻ và so sánh 2 - 3 ứng viên; HR công ty khác truy cập nhận `403`. Nguồn: `hr-queries.ts:808-831`, `app/api/applications/[id]/route.ts`.
- <a id="ac-09-3"></a>`AC-09.3` (error / success) HR chuyển trạng thái theo `HR_TRANSITIONS` (chuyển sang `rejected` không có `rejection_reason` trả `400`, đồng thời hủy lịch phỏng vấn `scheduled`), chấm `1..5` sao, gắn `<= 10` thẻ và thêm/xóa ghi chú nội bộ (chỉ tác giả tạo ghi chú mới xóa được). Nguồn: `app/api/applications/[id]/route.ts`, `notes/route.ts`.
- <a id="ac-09-4"></a>`AC-09.4` (boundary) `POST /api/applications/bulk` với `mode = "unsuitable"` và `dryRun = true` trả danh sách xem trước, giữ nguyên đơn đã vào `interviewing`/`offered`/`accepted` (`protected_count`) và tự bỏ qua email tài khoản mẫu khi gửi thư SMTP. Nguồn: `app/api/applications/bulk/route.ts`, `mail-service.ts:40-62`.
- <a id="ac-09-5"></a>`AC-09.5` (success) `GET /api/applications/export` xuất tệp CSV 15 cột có UTF-8 BOM theo đúng bộ lọc đang chọn. Nguồn: `app/api/applications/export/route.ts`.

## UC-10. Quản lý lịch phỏng vấn, thông báo và thống kê

Tác nhân: Nhà tuyển dụng (`hr`), Ứng viên (`candidate`).

- <a id="ac-10-1"></a>`AC-10.1` (success / error) Khi HR tạo lịch phỏng vấn (`15..480` phút, có link họp hoặc địa điểm) trên đơn chưa kết thúc, hệ thống kiểm tra trùng khung giờ với lịch `scheduled` khác của cùng HR (`409 { conflict: true }` nếu chưa bật `force`), tự chuyển đơn `pending`/`reviewing` sang `interviewing` và gửi thông báo. Nguồn: `lib/hr/interviews.ts:19-84`, `app/api/interviews/route.ts`.
- <a id="ac-10-2"></a>`AC-10.2` (boundary) Lịch đã `cancelled` hoặc `no_show` không cho sửa giờ; khi HR gửi phiếu chấm `feedback` 4 tiêu chí, lịch `scheduled` tự chuyển sang `completed`. Nguồn: `app/api/interviews/[id]/route.ts`.
- <a id="ac-10-3"></a>`AC-10.3` (success) Ứng viên phản hồi lịch `scheduled` (`accepted`, `declined`, `reschedule_requested`) sẽ gửi thông báo cho HR; cả hai bên tải được tệp `phong-van-<id>.ics` có nhắc hẹn `VALARM` trước 30 phút. Nguồn: `app/api/interviews/[id]/route.ts`, `ics/route.ts`.
- <a id="ac-10-4"></a>`AC-10.4` (success) Chuông thông báo đọc `GET /api/notifications` mỗi 30 giây và đánh dấu đã đọc qua `PATCH /api/notifications`. Nguồn: `hooks/hr/use-hr-data.ts:567`, `app/api/notifications/route.ts`.
- <a id="ac-10-5"></a>`AC-10.5` (success) `GET /api/hr/analytics?days=` (`7..90`) trả số liệu KPI, phễu chuyển đổi 5 bước tính từ `status_history`, phân bố 3 nhãn AI, biểu đồ ngày và tin hết hạn trong `<= 7` ngày của riêng công ty HR đó. Nguồn: `lib/hr/hr-queries.ts:968-1236`.
