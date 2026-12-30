# Triển khai tự động CI/CD và vận hành hệ thống

> Mục đích: Đặc tả quy trình CI/CD 6 chặng trên GitHub Actions, đóng gói container GHCR, cơ chế quản lý bí mật, quản lý phiên bản kèm tự động hoàn tác (Rollback) và giám sát sau triển khai trên `https://dungviec.vincode.xyz` (`TC2.6` - Minh chứng số 9).
> Nguồn: `.github/workflows/ci-cd.yml`, `.github/workflows/uptime-monitor.yml`, `web/Dockerfile`, `ai-service/Dockerfile`, `docker-compose.yml`, `web/src/app/api/health/route.ts`.
> Rà soát lần cuối: 2026-12-30

## 1. Cấu trúc Pipeline CI/CD 6 chặng

<a id="cicd-stages"></a>
Tệp cấu hình [`.github/workflows/ci-cd.yml`](../../.github/workflows/ci-cd.yml) định nghĩa 6 chặng kiểm định, đóng gói và triển khai tự động:

![Hình 6.1. Luồng thực thi pipeline CI/CD 6 chặng và cơ chế tự động hoàn tác](../03-technical/diagrams/H6_1_cicd_pipeline.png)

| Chặng | Định danh Job | Công cụ thực thi | Ngưỡng chặn chất lượng |
|---|---|---|---|
| Chặng 1 | `lint-and-static-analysis` | `next typegen`, `tsc --noEmit`, `ESLint 9`, `Ruff`, `jscpd 4.0.5` | `0` lỗi kiểu, `0` lỗi lint, trùng lặp mã `<= 3%` |
| Chặng 2 | `automated-tests` | Node Test Runner (`tsx`), `Pytest` | `100%` bài kiểm thử đơn vị Web (`5/5`) và AI (`4/4`) vượt qua |
| Chặng 3 | `security-and-secret-scan` | `Gitleaks 8.24.2`, `Bandit (-lll)`, `npm audit` | `0` rò rỉ khóa bí mật, `0` lỗ hổng mức `High` hoặc `Critical` |
| Chặng 4 | `build-verification` | `next build` (`Next.js 16.5.3`) | Biên dịch thành công toàn bộ trang tĩnh, trang SSR và 34 tuyến API |
| Chặng 5 | `package-docker-ghcr` | Docker Buildx + GitHub Container Registry (`ghcr.io`) | Đóng gói đa tầng `dungviec-web` và `dungviec-ai` (`linux/amd64`), gắn nhãn `sha-<7>` và `vX.Y.Z` |
| Chặng 6 | `deploy-production` | OpenSSH Forced-Command + Cloudflare Tunnel + `curl` | Cập nhật container trên VPS, xác nhận `HTTP 200` tại `/api/health`; nếu lỗi tự động Rollback |

## 2. Kiến trúc vùng triển khai cô lập trên máy chủ Production

<a id="cicd-architecture"></a>
Môi trường Production vận hành tại **`https://dungviec.vincode.xyz`** trên máy chủ Ubuntu 24.04.4 LTS (`4 vCPU`, `15 GiB RAM`, `484 GB SSD`). Toàn bộ tài nguyên của hệ thống đặt trong thư mục cô lập `/srv/apps/dungviec` trên mạng Docker riêng `dungviec_net`:

![Hình 6.2. Kiến trúc triển khai cô lập trên máy chủ Ubuntu VPS qua Cloudflare Tunnel](../03-technical/diagrams/H6_2_kien_truc_trien_khai.png)

- `dungviec-cloudflared`: duy trì kết nối đường hầm đi ra (outbound) tới Cloudflare Edge cho tên miền `dungviec.vincode.xyz`, giúp tường lửa `ufw` chỉ cần mở cổng `22/tcp`.
- `dungviec-web`: chạy ảnh `ghcr.io/phamkhoa18/dungviec-web`, gắn ổ đĩa bền vững `/srv/apps/dungviec/storage` chứa 208 tệp CV PDF và ảnh WebP.
- `dungviec-ai`: chạy ảnh `ghcr.io/phamkhoa18/dungviec-ai` (gồm PyTorch CPU, `bge_m3_hybrid_head.pt` và `tesseract-ocr-vie`), gắn volume `dungviec_hf_cache` để giữ mô hình nền `BAAI/bge-m3`.
- `dungviec-mongo`: chạy `mongo:7.0` lưu 11 bộ sưu tập nghiệp vụ (`219` tài khoản, `17` công ty, `23` tin tuyển dụng, `202` hồ sơ CV, `201` đơn ứng tuyển) và `28` chỉ mục.

## 3. Quản lý khóa bí mật và phân quyền triển khai

<a id="cicd-secrets"></a>
1. Không lưu khóa bí mật trong Git: biến `VPS_HOST` và `VPS_SSH_DEPLOY_KEY` lưu trong GitHub Actions Encrypted Secrets; biến `JWT_SECRET` và `SMTP_*` lưu riêng tại `/srv/apps/dungviec/.env` (`chmod 600`).
2. Khóa SSH giới hạn lệnh (`Forced-Command`): khóa công khai `ed25519` trên VPS gắn ràng buộc `command="/srv/apps/dungviec/deploy.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty`. Kịch bản `deploy.sh` kiểm tra đối số bằng biểu thức chính quy `^(--rollback|latest|v[0-9]+\.[0-9]+\.[0-9]+|sha-[0-9a-f]{7,40})$` và từ chối mọi lệnh hệ thống tùy ý.
3. Xác thực Registry ngắn hạn: Chặng 6 truyền `GITHUB_TOKEN` tạm thời qua luồng `stdin` để kéo ảnh từ `ghcr.io` rồi gọi `docker logout ghcr.io` ngay lập tức; GitHub tự thu hồi token khi lượt chạy kết thúc.

## 4. Quản lý phiên bản và hoàn tác (Rollback)

<a id="cicd-rollback"></a>
- Gắn nhãn kép: mỗi lượt đóng gói sinh nhãn commit `sha-<7 ký tự>` và nhãn phát hành `v1.0.0`, `v1.0.1`, `v1.0.2`. Mã phiên bản được gán vào `APP_VERSION` và phản hồi trực tiếp tại `GET /api/health`.
- Tự động hoàn tác (`Auto-Rollback`): sau khi khởi chạy phiên bản mới, `deploy.sh` kiểm tra nối tiếp `dungviec-ai:8008/api/v1/health` và `dungviec-web:3000/api/health`; nếu không đạt trạng thái `ok`, kịch bản tự động khôi phục lại `ACTIVE_TAG` liền trước và ghi biên bản `AUTO_ROLLBACK_EXECUTED`.
- Hoàn tác chủ động (`Manual Rollback`): kích hoạt qua `workflow_dispatch` (`operation=rollback`) trên GitHub Actions hoặc lệnh `/srv/apps/dungviec/deploy.sh --rollback` để quay về `PREVIOUS_TAG` lưu trong `.deploy_state`.

## 5. Giám sát sức khỏe, nhật ký tập trung và cảnh báo

<a id="cicd-monitoring"></a>
- Điểm đo sâu `GET /api/health` ([`web/src/app/api/health/route.ts`](../../web/src/app/api/health/route.ts)): kiểm tra lệnh `ping` MongoDB và trạng thái nạp mô hình của `ai-service`, trả `HTTP 200` khi cả hai khỏe mạnh hoặc `HTTP 503` khi suy giảm.
- Nhật ký tập trung: thu thập qua `docker compose logs` trên mạng `dungviec_net` và tệp kiểm toán `/srv/apps/dungviec/deploy-history.log`.
- Giám sát định kỳ & cảnh báo: quy trình [`.github/workflows/uptime-monitor.yml`](../../.github/workflows/uptime-monitor.yml) chạy mỗi 30 phút (`*/30 * * * *`) kiểm tra `https://dungviec.vincode.xyz/api/health`, ghi bảng độ trễ vào `GITHUB_STEP_SUMMARY` và phát thông báo lỗi qua Email GitHub khi dịch vụ ngưng phản hồi.

## 6. Hồ sơ nhật ký đối chứng (`evidence/`)

- [`evidence/07_Pipeline_Runs.txt`](evidence/07_Pipeline_Runs.txt): danh sách các lượt chạy, thời gian thực thi và tỷ lệ build xanh trích xuất từ GitHub Actions API.
- [`evidence/08_Deploy_And_Rollback.txt`](evidence/08_Deploy_And_Rollback.txt): nhật ký triển khai các phiên bản, diễn tập Rollback thực tế và kiểm chứng chặn lệnh SSH trái phép trên VPS.
- [`evidence/09_Health_Check_Live.txt`](evidence/09_Health_Check_Live.txt): tiêu đề phản hồi HTTPS Cloudflare và dữ liệu JSON trực tiếp từ `https://dungviec.vincode.xyz/api/health`.
