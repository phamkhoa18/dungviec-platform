# Ghi chú giao diện và điều hướng

> Mục đích: Liệt kê cây 15 tuyến trang Next.js App Router, cơ chế chặn quyền phía trình duyệt và các thành phần giao diện dùng chung.
> Nguồn: `web/src/app/**`, `web/src/components/**`, `web/src/hooks/**`.
> Rà soát lần cuối: 2026-12-29

## 1. Cấu trúc tuyến trang (`web/src/app/`)

Ứng dụng chạy trên một cổng Next.js duy nhất (`:3000`), chia làm 3 nhóm đường dẫn:

```text
/                                   SSR trang chủ (công khai)
/viec-lam                           SSR danh sách tin + lọc client (công khai)
/viec-lam/[slug]                    SSR chi tiết tin + ApplyDialog (công khai; draft/archived -> 404)
/cong-ty/[slug]                     SSR trang doanh nghiệp (công khai)
/dang-nhap                          Đăng nhập 2 tab vai trò (công khai)
/dang-ky                            Đăng ký; HR có bước tra MST VietQR (công khai)
/quen-mat-khau                      Khôi phục mật khẩu 3 bước OTP (công khai)
/tai-khoan-demo                     SSR danh bạ tài khoản mẫu (công khai, phục vụ kiểm thử)

/ung-vien/tai-khoan                 CandidateAccountClient tự kiểm tra phiên (?tab=info|cv|applications|profile)
/ung-vien/don-ung-tuyen             redirect -> /ung-vien/tai-khoan?tab=applications

/nha-tuyen-dung/*                   Bọc bởi layout.tsx -> HrGuard + HrShell (yêu cầu role === "hr")
  /nha-tuyen-dung/tong-quan         Bảng KPI, phễu 5 bước, biểu đồ ngày
  /nha-tuyen-dung/tin-tuyen-dung    Danh sách tin 5 tab + JobFormDialog
  /nha-tuyen-dung/ung-vien          Danh sách / Kanban (?view=kanban) + khung 360 độ
  /nha-tuyen-dung/lich-phong-van    6 tab lịch hẹn + phiếu chấm 4 tiêu chí
  /nha-tuyen-dung/cong-ty           Thông tin pháp lý MST + tải logo/ảnh bìa/avatar
```

## 2. Cơ chế kiểm tra phiên trên giao diện (Client Guards)

Vì không đặt `middleware.ts`, việc chặn màn hình được xử lý ở component bọc ngoài, còn bảo mật dữ liệu thực sự nằm ở các Route Handler `/api/*`:

| Thành phần | Vị trí | Hành vi khi chưa đủ quyền |
|---|---|---|
| `HrGuard` | `web/src/components/hr/hr-guard.tsx` (gắn trong `app/nha-tuyen-dung/layout.tsx`) | Chưa đăng nhập -> `router.replace("/dang-nhap?role=hr&redirect=<path>")`. Đang đăng nhập bằng `candidate` -> hiển thị thẻ báo tài khoản hiện tại là ứng viên, không dựng màn hình HR. |
| `CandidateAccountClient` | `web/src/components/candidate/candidate-account-client.tsx` | Chưa đăng nhập -> hiển thị khung mời đăng nhập/đăng ký. Đang đăng nhập bằng `hr` -> hiển thị thông báo khu vực dành cho ứng viên. |
| `ApplyDialog` | `web/src/components/job/apply-dialog.tsx` | Khách bấm "Ứng tuyển ngay" -> mở gợi ý đăng nhập ứng viên; tài khoản `hr` bấm -> hiện thông báo yêu cầu dùng tài khoản ứng viên. |

## 3. Thành phần và hộp thoại dùng chung

| Thành phần | Tệp mã nguồn | Nơi sử dụng và lưu ý hành vi |
|---|---|---|
| `SiteHeader` & `HrShell` | `components/layout/site-header.tsx`, `components/hr/hr-shell.tsx` | `SiteHeader` dùng cho khu công khai và ứng viên (có thanh điều hướng đáy trên mobile); `HrShell` dùng riêng cho 5 trang `/nha-tuyen-dung/*` kèm nút "Đăng tin" cố định. |
| `NotificationBell` | `components/shared/notification-bell.tsx`, `hooks/hr/use-hr-data.ts:567` | Gắn ở cả `SiteHeader` và `HrShell`; tự gọi `GET /api/notifications?limit=30` mỗi `30.000 ms` (`refetchInterval`), không dùng WebSocket. |
| `LocationPicker` | `components/shared/location-picker.tsx`, `hooks/use-provinces.ts` | Dùng ở trang chủ, `/viec-lam` và `JobFormDialog`; nạp 34 tỉnh/thành từ `/api/locations/provinces` kèm hai mục `Toàn quốc` và `Remote`. |
| `ImageUploadField` | `components/shared/image-upload-field.tsx` | Dùng cho avatar, logo và ảnh bìa; nén thử trên `<canvas>` trình duyệt sang WebP (`0.88 -> 0.62`) trước khi gửi `POST /api/media/upload` để `sharp` chuẩn hóa lần hai; có hỗ trợ dán URL trực tiếp. |
| `CvPreviewDialog` | `components/hr/cv-preview-dialog.tsx` | Mở từ khung 360 độ của HR và tab CV của ứng viên; gồm 2 tab *Bản gốc PDF* (`iframe` tới `/api/files/cv/[id]`) và *Văn bản trích xuất* (`raw_text`); tệp `.docx` hiển thị văn bản kèm nút tải tệp. |
| `HrQuickSearch` | `components/hr/hr-quick-search.tsx` | Mở bằng phím `Ctrl+K` / `Cmd+K` trong `HrShell` (trên bảng ứng viên có thêm phím `/` nhảy vào ô lọc); tìm nhanh ứng viên trên server, tin tuyển dụng và các lối tắt lọc. |
| Đồng bộ bộ lọc qua URL | `app/nha-tuyen-dung/ung-vien/ung-vien-view.tsx` | Các tham số `jobId`, `appId`, `fit`, `status`, `q`, `unviewed`, `fromDate`, `toDate`, `sortBy`, `view` đều ghi lên query string để giữ trạng thái khi tải lại trang hoặc bấm từ trang Tổng quan sang. |
