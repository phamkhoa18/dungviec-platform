# Đặc tả API

> Mục đích: Liệt kê toàn bộ 33 tệp `route.ts` (50 phương thức HTTP) của ứng dụng Next.js và 5 điểm cuối của dịch vụ AI Python kèm quyền truy cập, đầu vào/đầu ra và mã lỗi.
> Nguồn: `web/src/app/api/**/route.ts`, `web/src/lib/db/{server-auth,ai-client}.ts`, `web/src/lib/hr/{hr-server,hr-queries}.ts`, `ai-service/{main,cli}.py`.
> Rà soát lần cuối: 2026-12-29

Đặc tả OpenAPI 3.0 tương ứng nằm tại [`openapi-web.yaml`](openapi-web.yaml) và [`openapi-ai.yaml`](openapi-ai.yaml). Sơ đồ phân nhóm API nằm tại [`diagrams.md`](diagrams.md).

## Quy ước chung trong mã nguồn

- Không có `middleware.ts`. Từng route tự gọi `getSessionUser()` hoặc `requireHr()`; phiên đăng nhập truyền qua cookie `dv_token`.
- Tất cả các thao tác tạo mới thành công (`register`, `POST /api/jobs`, `POST /api/applications`, `POST /api/interviews`, `POST /api/cv-profiles`) đều trả mã `200` kèm JSON `{ status: "ok", ... }` (không trả `201`).
- Chưa đăng nhập trả `401`; sai vai trò hoặc khác công ty sở hữu trả `403`; không tìm thấy (hoặc khách mở tin `draft`/`archived`, hoặc ứng viên hỏi đơn của người khác) trả `404`; trùng dữ liệu hoặc trùng lịch trả `409`.

---

## 1. Xác thực và tài khoản (`web/src/app/api/auth/*` - 7 tệp)

| Đường dẫn | Verb | Quyền | Đầu vào chính | Phản hồi | Mã lỗi đáng chú ý |
|---|---|---|---|---|---|
| `/api/auth/register` | POST | Công khai | `{ email, password(>=6), full_name(>=2), phone?, role, tax_code?(HR), website?, description? }` | `{ status, user, company, ... }` + `Set-Cookie: dv_token` | `400` thiếu trường; `409` trùng email hoặc `DUPLICATE_TAX_CODE`; `404`/`422`/`503` lỗi tra cứu MST VietQR |
| `/api/auth/login` | POST | Công khai | `{ email, password, role? }` | `{ status, user, company, ... }` + `Set-Cookie` | `401` sai thông tin; `403` chọn sai tab vai trò (`admin` bỏ qua kiểm tra tab) |
| `/api/auth/logout` | POST | Công khai | Không có | Xóa cookie `dv_token` | - |
| `/api/auth/me` | GET | Tùy chọn | Không có | `{ user, company, cv_profiles, candidate_profile, applied_job_ids }` (rỗng nếu chưa đăng nhập) | - |
| `/api/auth/me` | PUT | Đã đăng nhập | `{ full_name?(2..100), phone?, avatar_url?, new_password?(>=6) }` | Ngữ cảnh mới + cấp lại cookie; xóa tệp avatar cũ | `400` sai mẫu SĐT/URL; `401` chưa đăng nhập |
| `/api/auth/forgot-password` | POST | Công khai | `{ email }` | `{ status, expires_in_sec: 600, resend_cooldown_sec: 60 }` (trung tính cả khi email không tồn tại) | `429` trong 60s chờ (`retry_after_sec`); `502` lỗi SMTP (không ghi DB) |
| `/api/auth/verify-reset-otp` | POST | Công khai | `{ email, otp(/^\d{6}$/) }` | `{ status, reset_token(64 hex) }` | `400` mã sai/hết hạn; `429` sai đủ 5 lần |
| `/api/auth/reset-password` | POST | Công khai | `{ email, reset_token, new_password(>=6) }` | `{ status, role, message }` | `400` token sai hoặc hết hạn 10 phút |

## 2. Tin tuyển dụng (`web/src/app/api/jobs/*` - 5 tệp)

| Đường dẫn | Verb | Quyền | Đầu vào chính | Phản hồi | Mã lỗi đáng chú ý |
|---|---|---|---|---|---|
| `/api/jobs` | GET | Công khai (`scope=hr` hoặc `mine=1` cần `hr`) | Query `q`, `category`, `city`, `type`, `sort`(`moi`\|`luong`), `page`, `limit`(`<=100`); HR: `status`, `q` | Công khai: `{ jobs[], total, page, limit }` (chỉ tin `active` còn hạn); HR: `{ jobs[] }` kèm `jobStats` (`stale_count`, `avg_ai_score`...) | `401`/`403` nếu truyền `scope=hr` không phải HR |
| `/api/jobs` | POST | `hr` (có `company`) | Các trường `parseJobInput` (`title`, `location`, `description`, `requirements`, `required_skills<=25`, `salary_*`, `deadline`, `status`: `draft`\|`active`) | `{ status, job }` (sinh `slug`, `jd_hash`) | `400` thiếu trường bắt buộc của tin `active` hoặc hạn quá khứ |
| `/api/jobs/[id]` | GET | Công khai cho `active`/`closed`; `draft`/`archived` chỉ `hr` sở hữu | `id` số, `_id` hoặc `slug` | `{ job, company, applications_count }` | `404` không thấy hoặc khách mở tin nháp/lưu trữ |
| `/api/jobs/[id]` | PUT, PATCH | `hr` sở hữu | Một phần `parseJobInput` (`PATCH` gọi chung `PUT`) | `{ status, jd_changed, job }` (cảnh báo số đơn lệch điểm) | `400` dữ liệu sai; `403` khác công ty; `404` |
| `/api/jobs/[id]` | DELETE | `hr` sở hữu | Không có | `{ status, archived: boolean }` (đã có đơn -> chuyển `archived`; chưa có đơn -> xóa cứng) | `403`, `404` |
| `/api/jobs/[id]/duplicate` | POST | `hr` sở hữu | Không có | Bản `draft` mới `"<title> (Bản sao)"`, hạn `+30 ngày` nếu hạn cũ đã qua | `403`, `404` |
| `/api/jobs/[id]/rescore-all` | POST | `hr` sở hữu | `{ onlyStale?: true }` | `{ status, rescored, failed }` (gọi tuần tự từng đơn chưa rút) | `403`, `404` |
| `/api/jobs/[id]/view` | POST | Công khai | `id` số nguyên | `{ status: "ok", view_count }` (hoặc `"ignored"` nếu không `active`) | - |

## 3. Hồ sơ năng lực và tệp CV (`candidate-profile`, `cv-profiles`, `files/cv` - 5 tệp)

| Đường dẫn | Verb | Quyền | Đầu vào chính | Phản hồi | Mã lỗi đáng chú ý |
|---|---|---|---|---|---|
| `/api/candidate-profile` | GET | `candidate` | Không có | `{ candidate_profile }` (tự tạo bản ghi rỗng nếu chưa có) | `401` |
| `/api/candidate-profile` | PUT | `candidate` | Thông tin cá nhân, `skills[]`, `experiences[]`, `educations[]`, `projects[]`, `certifications[]`, `languages[]` | `{ status, candidate_profile }` + cấp lại cookie | `400`, `401` |
| `/api/cv-profiles` | GET | `candidate` | Không có | `{ cv_profiles[] }` (chưa `archived`, sắp `id` giảm dần) | `401`, `403` |
| `/api/cv-profiles` | POST | `candidate` | Multipart `{ file, cv_title? }` hoặc JSON `{ file_name, cv_title?, file_base64 \| raw_text }` | `{ status, cv_profile, message }` | `400` vi phạm `QT-01` (`.pdf`/`.docx`, `<= 5 MB`, `raw_text <= 100.000` ký tự) |
| `/api/cv-profiles?id=` | DELETE | `candidate` sở hữu | Query `id` | `{ status }` (đã dùng nộp đơn -> `archived = true`; chưa dùng -> xóa tệp & bản ghi) | `401`, `404` |
| `/api/cv-profiles/[id]` | PATCH, DELETE | `candidate` sở hữu | `PATCH`: `{ is_default?, cv_title?(2..120) }` | `{ status, cv_profile }` | `400`, `403`, `404` |
| `/api/cv-profiles/[id]/reparse` | POST | `candidate` sở hữu | Không có | `{ status, cv_profile }` (đọc lại tệp trên đĩa qua AI) | `400`, `403`, `404` |
| `/api/files/cv/[id]` | GET | Chủ CV hoặc `hr` có đơn liên quan | Query `?download=1` | Luồng nhị phân PDF (`inline`) / DOCX (`attachment`), `Cache-Control: private, no-store` | `401`, `403`, `404` |

## 4. Đơn ứng tuyển và sàng lọc (`web/src/app/api/applications/*` - 5 tệp)

| Đường dẫn | Verb | Quyền | Đầu vào chính | Phản hồi | Mã lỗi đáng chú ý |
|---|---|---|---|---|---|
| `/api/applications` | GET | `candidate` hoặc `hr` | Query `jobId`, `status`, `fit`, `q`, `minScore`, `maxScore`, `unviewed`, `days`, `fromDate`, `toDate`, `sortBy`, `page`, `limit`(`<=200`), `compact` | `{ applications[], total, page, limit, totalPages, summary?(HR) }` (`candidate` bị cắt toàn bộ trường điểm AI/HR) | `401`, `403` |
| `/api/applications` | POST | `candidate` | Multipart hoặc JSON `{ job_id\|job_slug, cv_profile_id?, cover_letter?(<=3000), file? }` | `{ status, application, cv_profile }` (ghi `cv_snapshot` trước, chấm AI sau) | `400` tin đóng/thiếu CV/sai tệp; `403` nếu là HR; `409` nộp trùng |
| `/api/applications/[id]` | GET | `candidate` sở hữu hoặc `hr` sở hữu tin | `id` | `{ application }` đầy đủ 360 độ cho HR (lần đầu tự ghi `viewed_by_hr_at`); bản rút gọn cho UV | `401`, `403` (HR khác công ty), `404` (UV hỏi đơn người khác) |
| `/api/applications/[id]` | PATCH | `candidate` (rút đơn) hoặc `hr` sở hữu | UV: `{ action: "withdraw", note? }`; HR: `{ status?, rejection_reason?, note?, rating?(1..5), tags?(<=10), hr_notes? }` | `{ status, application }` | `400` bước chuyển sai hoặc từ chối thiếu lý do; `403`, `404` |
| `/api/applications/[id]` | POST | `hr` sở hữu | Không có | `{ status, ai_evaluation }` (chấm lại 1 đơn, đẩy điểm cũ vào `history`) | `403`, `404`, `500` |
| `/api/applications/[id]/notes` | GET, POST, DELETE | `hr` sở hữu (xóa cần đúng `author_id`) | `POST`: `{ content(2..2000) }`; `DELETE`: `?noteId=` | `{ notes[] }` hoặc `{ status, note }` | `400`, `403`, `404` |
| `/api/applications/bulk` | POST | `hr` | Chế độ `ids` (`ids[]<=500`, `status`, ...) hoặc `mode: "unsuitable"` (`jobId`, `fitMode`, `maxScore`, `dryRun`, `excludeIds`, `rejection_reason`, `send_email`) | `dryRun`: danh sách khớp, `protected_count`, `demo_email_count`; thực thi: `{ updated[], skipped[], emails_sent, emails_skipped_demo }` | `400`, `401`, `403` |
| `/api/applications/export` | GET | `hr` | Cùng bộ query lọc với `GET /api/applications` | Tệp `text/csv` UTF-8 BOM 15 cột `danh-sach-ung-vien-YYYY-MM-DD.csv` | `401`, `403` |

## 5. Phỏng vấn, doanh nghiệp, media, thông báo và tiện ích (11 tệp)

| Đường dẫn | Verb | Quyền | Đầu vào chính | Phản hồi | Mã lỗi đáng chú ý |
|---|---|---|---|---|---|
| `/api/interviews` | GET | `candidate` hoặc `hr` | Query `from`, `to`, `applicationId`, `status` | `{ interviews[] }` (`feedback = null` với ứng viên) | `401`, `403` |
| `/api/interviews` | POST | `hr` sở hữu đơn | `{ application_id, scheduled_at, duration_min(15..480), mode, location, interviewer?, message?, force? }` | `{ status, interview }` (tự đưa đơn `pending`/`reviewing` sang `interviewing`) | `400` thiếu địa điểm/link hoặc đơn đã đóng; `409 { conflict: true }` trùng lịch HR |
| `/api/interviews/[id]` | PATCH | `candidate` hoặc `hr` sở hữu | UV: `{ response, note? }`; HR: giờ hẹn, `status`, `feedback`, `force?` | `{ status, interview }` | `400` sửa lịch đã `cancelled`/`no_show`; `403`, `404`, `409` |
| `/api/interviews/[id]/ics` | GET | `candidate` hoặc `hr` của buổi hẹn | Không có | Tệp `text/calendar` `phong-van-<id>.ics` (`VALARM` 30 phút) | `401`, `403`, `404` |
| `/api/companies` | GET, PUT | `GET` công khai; `PUT` `hr` | `PUT`: `{ industry, company_size, website, description, benefits[]<=12, social_links, logo_url, cover_url }` | `GET`: `{ companies[], myCompany }`; `PUT`: `{ status, company }` | `400` URL sai; `403` không phải HR |
| `/api/media/upload` | POST, DELETE | Đã đăng nhập (`company_*` chỉ `hr`) | `POST`: multipart `{ kind, file }`; `DELETE`: `?kind=` | `{ status, url, bytes, savedPercent, width, height }` | `400` sai magic bytes / `> 10 MB`; `401`, `403` |
| `/api/files/media/[kind]/[filename]` | GET | Công khai | `kind`, `filename` (`^[a-zA-Z0-9._-]+$`) | Luồng ảnh WebP, `nosniff`, `max-age=31536000, immutable` | `400`, `404` |
| `/api/notifications` | GET, PATCH | `GET` tùy chọn; `PATCH` đã đăng nhập | `GET`: `?limit<=100`; `PATCH`: `{ ids?: number[], all?: boolean }` | `{ notifications[], unread }` / `{ status, updated }` | `401` khi `PATCH` chưa đăng nhập |
| `/api/hr/analytics` | GET | `hr` | Query `?days=` (`7..90`, mặc định `30`) | `{ kpis, funnel, status_breakdown, fit_distribution, daily[], per_job[], upcoming_interviews[], expiring_jobs[], recent_activity[] }` | `401`, `403` |
| `/api/lookup/tax/[mst]` | GET | Công khai | `mst` (10 hoặc 13 chữ số) | `{ company }` từ VietQR (cache 7 ngày) | `400`, `404`, `422`, `503` |
| `/api/locations/provinces` | GET | Công khai | Không có | `{ provinces[], source }` (cache 24 giờ) | - |
| `/api/ai/status` | GET | `hr` | Không có | `{ status, ai_service, database_stats }` | `401`, `403`, `500` |

## 6. Dịch vụ AI Python (`ai-service/main.py` cổng `8008` & `cli.py` - 5 endpoints)

| Đường dẫn HTTP | Action `cli.py` | Verb | Đầu vào | Đầu ra | Lỗi |
|---|---|---|---|---|---|
| `/api/v1/health` | `health` | GET | Không có | `{ status, service, model }` (thiết bị `cuda`/`mps`/`cpu`, trạng thái nạp `.pt`) | `500` |
| `/api/v1/model-info` | `model-info` | GET | Không có | `{ status, experiment: MODEL_EXPERIMENT_METADATA, runtime }` | `500` |
| `/api/v1/parse-cv` | `parse-cv` | POST | `{ file_name, file_base64?, raw_text? }` | `{ file_type, file_size_bytes, raw_text, ocr_required, ocr_applied, two_column_detected, extraction_method, page_count, processing_time_ms, extracted_skills[] }` | `400` (`ValueError` `QT-01`), `500` |
| `/api/v1/evaluate-fit` | `evaluate-fit` | POST | `{ cv_text, jd_text, required_skills? }` | `{ status, evaluation: { match_score, predicted_label, prob_good, prob_potential, prob_no_fit, probabilities, matched_skills, missing_skills, explanation, model_version, processed_time_ms } }` | `400`, `500` |
| `/api/v1/evaluate-fit-batch` | `evaluate-fit-batch` | POST | `{ jd_text, required_skills?, items: [{ id, cv_text }] }` (`<= 50` mục) | `{ status, results: [{ id, evaluation }] }` | `400`, `500` |
