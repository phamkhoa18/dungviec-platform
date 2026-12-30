# Lược đồ cơ sở dữ liệu

> Mục đích: Mô tả 11 bộ sưu tập nghiệp vụ và `_system` trong MongoDB `dungviec_ai_recruitment`, quy ước khóa kép, 28 chỉ mục và các trường dữ liệu thực tế.
> Nguồn: `web/src/lib/db/types.ts`, `web/src/lib/db/mongo-client.ts:15-162`, `web/src/lib/db/store.ts:727-1128`, `docs/03-technical/schema.dbml`.
> Rà soát lần cuối: 2026-12-29

Tệp nguồn DBML đã kiểm tra bằng `@dbml/cli` nằm tại [`schema.dbml`](schema.dbml), hình xuất lược đồ tại [`diagrams.md`](diagrams.md).

## Đặc điểm lưu trữ trong mã nguồn

- Chỉ dùng driver `mongodb ^7.9.1`, không dùng Mongoose hay JSON Schema validator trên DB; cấu trúc tài liệu do các interface trong `web/src/lib/db/types.ts` kiểm soát.
- Mỗi tài liệu nghiệp vụ có hai khóa: `_id` (`BSON ObjectId`, khóa chính vật lý) và `id` (`int`, cấp từ `_system.counters` bằng `$max`). Toàn bộ 18 tham chiếu liên bảng đều nối qua số nguyên `id`; các trường `*_object_id` lưu chuỗi 24 hex thông thường.
- Mọi mốc thời gian (`created_at`, `updated_at`, `applied_at`, `scheduled_at`) lưu dạng chuỗi ISO-8601, không dùng `BSON Date`. Riêng `jobs.deadline` lưu chuỗi `'YYYY-MM-DD'` để so sánh theo ngày Việt Nam (`Asia/Ho_Chi_Minh`).
- Hai tệp `database/schema_mongodb_baocao2.js` và `database/schema_postgres_baocao2.sql` là bản phác thảo 6 bảng từ đầu kỳ, không có mã nào gọi tới. Lược đồ đang chạy được khởi tạo tại `mongo-client.ts:87-162` và `web/scripts/migrate-json-to-mongodb.mjs:331-380`.

---

## 1. Tài khoản và doanh nghiệp

### `_system` (`mongo-client.ts:31`)
Chứa 2 tài liệu kỹ thuật, không có chỉ mục phụ ngoài `_id`:
- `_id = "counters"`: `values` lưu số nguyên lớn nhất hiện tại của 11 bộ sưu tập.
- `_id = "meta"`: `values` lưu `{ schema_version: 3, catalog_version: 6 }`.

### `users` (`types.ts:26-37`)
Chỉ mục: `id` unique, `email` unique, `role`.

| Trường | Kiểu | Ràng buộc / Ghi chú |
|---|---|---|
| `_id`, `id` | `ObjectId`, `int` | PK vật lý và khóa nguyên `unique` |
| `email` | `string` | Bắt buộc, chữ thường, `unique` |
| `password_hash` | `string` | Bắt buộc; `scryptSync` 32 byte lưu kèm tiền tố `"$2b$10$"` (`store.ts:59-70`) |
| `full_name` | `string` | Bắt buộc (`2..100` ký tự) |
| `phone` | `string \| null` | Mẫu `^(\+84\|0)\d{9,10}$` |
| `role` | `UserRole` | `"candidate"` \| `"hr"` \| `"admin"` (dự phòng) |
| `avatar_url` | `string \| null` | Đường dẫn `/api/files/media/avatar/...` hoặc URL `http(s)` |
| `created_at`, `updated_at` | `string` | ISO-8601 |

### `companies` (`types.ts:44-65`)
Chỉ mục: `id` unique, `hr_user_id`. Lưu ý: không có chỉ mục DB trên `tax_code` (chống trùng MST kiểm tra trong `/api/auth/register` dòng `77`).

| Trường | Kiểu | Ràng buộc / Ghi chú |
|---|---|---|
| `_id`, `id` | `ObjectId`, `int` | PK vật lý và khóa nguyên `unique` |
| `hr_user_id`, `hr_object_id` | `int`, `string` | FK 1:1 tới `users.id` (ràng buộc 1 công ty/HR ở tầng ứng dụng) |
| `company_name`, `name` | `string` | Bắt buộc (`name` giữ bản sao của `company_name`); khóa sửa khi `verified = true` |
| `slug` | `string?` | Đường dẫn `/cong-ty/[slug]` |
| `tax_code`, `verified` | `string? \| null`, `boolean?` | MST 10/13 số và cờ xác thực VietQR |
| `address` | `string` | Bắt buộc; khóa sửa khi `verified = true` |
| `industry`, `company_size`, `website`, `description` | `string? \| null` | Thông tin giới thiệu công ty |
| `logo_url`, `cover_url` | `string? \| null` | Đường dẫn ảnh WebP |
| `benefits`, `social_links` | `string[]?`, `{ facebook?, linkedin? }?` | Tối đa 12 phúc lợi |
| `created_at`, `updated_at` | `string` | ISO-8601 |

### `password_resets` (`types.ts:452-465`)
Chỉ mục: `id` unique, `email` (không có TTL index; bản ghi quá 24 giờ được dọn khi gọi OTP mới).
- Các trường: `_id`, `id`, `user_id` (`-> users.id`), `email`, `otp_hash` (HMAC-SHA256), `attempts`, `max_attempts` (`5`), `expires_at`, `reset_token_hash`, `reset_token_expires_at`, `used_at`, `created_at`.

---

## 2. Tin tuyển dụng và hồ sơ ứng viên

### `jobs` (`types.ts:70-112`)
Chỉ mục: `id` unique, `(company_id, status)`, `hr_user_id`, `(location, job_category)`.

| Trường | Kiểu | Ràng buộc / Ghi chú |
|---|---|---|
| `_id`, `id`, `slug` | `ObjectId`, `int`, `string` | `id` unique; `slug` dạng `<slug>-<id>` |
| `company_id`, `company_object_id`, `hr_user_id` | `int`, `string`, `int` | FK tới `companies.id` và `users.id` |
| `title`, `level`, `job_category`, `category_slug` | `string` | `title >= 3` ký tự; `category_slug` thuộc 14 ngành trong `lib/data.ts` |
| `location`, `work_address`, `employment_type`, `vacancies` | `string`, `int?` | Tỉnh/thành, địa chỉ, hình thức làm việc, số lượng `1..500` |
| `salary_range`, `salary_min`, `salary_max`, `salary_negotiable`, `pay_type` | hỗn hợp | Lương hiển thị và cận số (triệu đồng) để sắp xếp `sort=luong` |
| `experience_required`, `education_required`, `gender_required`, `age_range` | `string? \| null` | Tiêu chí phụ |
| `description`, `requirements`, `benefits`, `jd_text` | `string` | `jd_text` ghép mô tả và yêu cầu gửi cho dịch vụ AI |
| `required_skills` | `string[]` | `1..25` kỹ năng khi `status = "active"` |
| `deadline`, `status`, `jd_hash` | `string` | `deadline` dạng `YYYY-MM-DD`; `status`: `active \| draft \| closed \| archived`; `jd_hash`: 16 hex SHA-1 |
| `urgent`, `tags`, `view_count`, `source` | `boolean?`, `string[]?`, `int?`, `string?` | `source`: `"hr"` \| `"catalog"` |
| `published_at`, `closed_at`, `created_at`, `updated_at` | `string` | ISO-8601 |

### `cv_profiles` (`types.ts:117-152`)
Chỉ mục: `id` unique, `user_id`.

| Trường | Kiểu | Ràng buộc / Ghi chú |
|---|---|---|
| `_id`, `id`, `user_id`, `user_object_id` | `ObjectId`, `int`, `int`, `string` | FK `user_id -> users.id` |
| `cv_title`, `file_name`, `file_path`, `file_url` | `string` | `file_path` trong `storage/cvs/...`; `file_url` là `/api/files/cv/<id>` |
| `file_type`, `file_size_bytes` | `'pdf' \| 'docx'`, `int` | `1 .. 5.242.880` byte |
| `raw_text`, `extracted_skills` | `string \| null`, `string[]` | Văn bản đọc từ AI và mảng kỹ năng cứng khớp taxonomy |
| `extraction_method`, `page_count`, `processing_time_ms` | `string?`, `int?`, `number?` | Siêu dữ liệu từ `layout_engine.py` |
| `ocr_required`, `ocr_applied`, `two_column_detected` | `boolean?` | Cờ thiếu chữ (`< 30` ký tự), đã chạy OCR và CV 2 cột |
| `parser_version`, `parse_status` | `string?`, `'parsed' \| 'needs_review' \| 'failed'` | `"doc-reader-v2"` |
| `parsed_data`, `years_of_experience`, `total_experience_months`, `education_level` | nullable | Để `null` ở luồng tải trực tiếp (`cv-record.ts:21-51`) |
| `is_default`, `archived`, `created_at`, `updated_at` | `boolean?`, `string` | `archived = true` khi xóa CV đã gắn với đơn ứng tuyển |

### `candidate_profiles` (`types.ts:426-449`)
Chỉ mục: `user_id` unique (1:1 với `users`), `id` (chỉ mục thường, không unique).
- Các trường: `_id`, `id`, `user_id`, `user_object_id`, `headline`, `date_of_birth`, `gender`, `address`, `city`, `links` (`{ linkedin, github, portfolio, other[] }`), `summary`, các mảng nhúng `skills[]`, `experiences[]`, `educations[]`, `projects[]`, `certifications[]`, `languages[]`, `total_experience_months`, `field_sources`, `last_synced_cv_id` (`-> cv_profiles.id`), `created_at`, `updated_at`.

---

## 3. Đơn ứng tuyển, chấm điểm AI, phỏng vấn và thông báo

### `applications` (`types.ts:158-200`)
Chỉ mục: `id` unique, `candidate_id`, `job_id`, và chỉ mục duy nhất có điều kiện `{ job_id: 1, candidate_id: 1 }` với `partialFilterExpression: { status: { $in: ["pending", "reviewing", "interviewing", "offered", "accepted", "rejected", "shortlisted"] } }` (`mongo-client.ts:107-125`).

| Trường | Kiểu | Ràng buộc / Ghi chú |
|---|---|---|
| `_id`, `id` | `ObjectId`, `int` | PK vật lý và khóa nguyên `unique` |
| `job_id`, `candidate_id`, `cv_profile_id` | `int` (+ `*_object_id`) | Ba FK nối `jobs.id`, `users.id`, `cv_profiles.id` |
| `cover_letter` | `string \| null` | Tối đa `3.000` ký tự |
| `status` | `ApplicationStatus` | `pending \| reviewing \| interviewing \| offered \| accepted \| rejected \| withdrawn` (+ `shortlisted` cũ) |
| `rejection_reason`, `viewed_by_hr_at` | `string?`, `string \| null` | Lý do từ chối (ẩn khỏi UV) và thời điểm HR mở đơn lần đầu |
| `rating`, `tags`, `hr_notes` | `int?`, `string[]?`, `string \| null` | `1..5` sao, `<= 10` thẻ nội bộ (ẩn khỏi UV) |
| `cv_snapshot` | `object?` | Nhúng `{ cv_title, file_name, file_type, raw_text, parsed_data, extracted_skills, years_of_experience, education_level, captured_at }` |
| `status_history` | `object[]?` | Mảng `{ from, to, by_user_id, by_role, at, note? }` |
| `source`, `applied_at`, `updated_at` | `string` | `source`: `"candidate"` \| `"demo_pool_200"` |

### `ai_evaluations` (`types.ts:207-232`)
Chỉ mục: `id` unique, `application_id` unique (1:0..1 với `applications`), `match_score: -1`. Không có cột `updated_at`.
- Các trường: `_id`, `id`, `application_id`, `application_object_id`, `model_name`, `model_version`, `match_score` (`0..100`), `predicted_label` (`Good Fit \| Potential Fit \| No Fit`), `prob_good`, `prob_potential`, `prob_no_fit`, `probabilities`, `matched_skills[]`, `missing_skills[]`, `explanation`, `processed_time_ms`, `evaluation_status` (`completed \| pending_evaluation \| ocr_required`), `jd_hash`, `history[]` (tối đa 10 mục cũ), `created_at`.

### `interviews` (`types.ts:247-267`)
Chỉ mục: `id` unique, `application_id`.
- Các trường: `_id`, `id`, `application_id`, `job_id`, `candidate_id`, `hr_user_id`, `round` (`int`), `scheduled_at`, `duration_min` (`15..480`), `mode` (`online \| offline`), `location`, `interviewer`, `message`, `status` (`scheduled \| completed \| cancelled \| no_show`), `candidate_response` (`pending \| accepted \| declined \| reschedule_requested`), `candidate_note`, `feedback` (`{ technical, communication, culture_fit, overall, result: pass|fail|consider, comment }` - ẩn khỏi UV), `created_at`, `updated_at`.

### `application_notes` (`types.ts:294-302`) và `notifications` (`types.ts:281-291`)
- `application_notes` (chỉ mục: `id` unique, `application_id`): `_id`, `id`, `application_id`, `author_id` (`-> users.id`), `author_name`, `content` (`2..2.000` ký tự), `created_at`.
- `notifications` (chỉ mục: `id` unique, `(user_id: 1, created_at: -1)`): `_id`, `id`, `user_id` (`-> users.id`), `type` (9 loại sự kiện), `title`, `body`, `link`, `read` (`boolean`), `created_at`.
