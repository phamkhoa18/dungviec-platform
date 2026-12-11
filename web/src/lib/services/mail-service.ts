import nodemailer from "nodemailer";
import { renderRejectionMessage } from "@/lib/recruitment/status";

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

const SYNTHETIC_DEMO_DOMAINS = [
  "@ungvien.vn",
  "@example.com",
  "@example.org",
  "@test.local",
  "@demo.local",
];

const SEED_PLACEHOLDER_EMAILS = new Set([
  "minhanh.dev@gmail.com",
  "hoangnam.da@gmail.com",
  "quocbao.civil@gmail.com",
  "thaovy.fe@gmail.com",
]);

const POOL_CV_FILE_PATTERN = /^CV_\d{3}_/i;

export function isSmtpConfigured(): boolean {
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");
  return Boolean(user && pass);
}

/**
 * Kiểm tra hồ sơ có thuộc nhóm dữ liệu mẫu / email giả lập hay không để tránh gửi SMTP
 * ra ngoài tới email thu thập từ bộ dữ liệu 200 CV hoặc email seed mặc định.
 */
export function isDemoOrSyntheticCandidateEmail(params: {
  email?: string | null;
  source?: string | null;
  cvFileName?: string | null;
}): boolean {
  const email = (params.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return true;
  if (params.source === "demo_pool_200") return true;
  if (params.cvFileName && POOL_CV_FILE_PATTERN.test(params.cvFileName)) {
    return true;
  }
  if (SEED_PLACEHOLDER_EMAILS.has(email)) return true;
  if (SYNTHETIC_DEMO_DOMAINS.some((suffix) => email.endsWith(suffix))) {
    return true;
  }
  return false;
}

function getSmtpConfig(): SmtpConfig {
  const host = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.trim().toLowerCase() === "true"
    : port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  // Gmail App Password thường hiển thị theo từng cụm 4 ký tự có khoảng trắng
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");
  const from = (process.env.SMTP_FROM || (user ? `"Đúng Việc" <${user}>` : "")).trim();

  if (!user || !pass) {
    throw new Error(
      "Chưa cấu hình tài khoản SMTP (SMTP_USER / SMTP_PASS) trong môi trường máy chủ."
    );
  }
  return { host, port, secure, user, pass, from };
}

function createTransporter() {
  const cfg = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return { transporter, cfg };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapEmailLayout(
  title: string,
  contentHtml: string,
  footerNote = "Email này được gửi tự động từ hệ thống tuyển dụng Đúng Việc."
): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#F4F6FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#222222;">
  <div style="max-width:540px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5EAF2;">
    <div style="background:#306BD9;padding:20px 24px;color:#FFFFFF;">
      <div style="font-size:18px;font-weight:700;letter-spacing:-0.2px;">Đúng Việc</div>
      <div style="font-size:12.5px;opacity:0.9;margin-top:2px;">${escapeHtml(title)}</div>
    </div>
    <div style="padding:24px;font-size:14.5px;line-height:1.65;color:#333333;">
      ${contentHtml}
    </div>
    <div style="padding:14px 24px;background:#F8FAFC;border-top:1px solid #EEF2F7;font-size:12px;color:#666666;">
      ${escapeHtml(footerNote)}
    </div>
  </div>
</body>
</html>`;
}

export async function sendPasswordResetOtpEmail(params: {
  to: string;
  fullName: string;
  otp: string;
  expiresMinutes: number;
}): Promise<void> {
  const { transporter, cfg } = createTransporter();
  const safeName = escapeHtml(params.fullName || "bạn");
  const safeOtp = escapeHtml(params.otp);
  const mins = params.expiresMinutes;

  const html = wrapEmailLayout(
    "Xác minh đặt lại mật khẩu",
    `
      <p style="margin:0 0 12px;">Xin chào <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px;">Chúng tôi nhận được yêu cầu khôi phục mật khẩu cho tài khoản <strong>${escapeHtml(params.to)}</strong>. Vui lòng nhập mã xác minh dưới đây:</p>
      <div style="margin:18px 0;padding:16px;background:#F2F6FC;border:1px dashed #306BD9;border-radius:12px;text-align:center;">
        <span style="font-size:30px;font-weight:700;letter-spacing:8px;color:#306BD9;font-family:monospace;">${safeOtp}</span>
      </div>
      <p style="margin:0 0 8px;font-size:13.5px;color:#555555;">Mã có hiệu lực trong <strong>${mins} phút</strong> và chỉ dùng được một lần.</p>
      <p style="margin:0;font-size:13px;color:#777777;">Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email — mật khẩu hiện tại của bạn vẫn an toàn.</p>
    `,
    "Email này được gửi tự động từ hệ thống Đúng Việc. Vui lòng không chia sẻ mã xác minh cho bất kỳ ai."
  );

  const text = [
    `Xin chào ${params.fullName || "bạn"},`,
    "",
    `Mã xác minh đặt lại mật khẩu Đúng Việc của bạn là: ${params.otp}`,
    `Mã có hiệu lực trong ${mins} phút và tối đa 5 lần nhập sai.`,
    "",
    "Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.",
  ].join("\n");

  await transporter.sendMail({
    from: cfg.from,
    to: params.to,
    subject: `[Đúng Việc] Mã xác minh đặt lại mật khẩu: ${params.otp}`,
    text,
    html,
  });
}

export async function sendPasswordResetSuccessEmail(params: {
  to: string;
  fullName: string;
}): Promise<void> {
  const { transporter, cfg } = createTransporter();
  const safeName = escapeHtml(params.fullName || "bạn");
  const timeStr = new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());

  const html = wrapEmailLayout(
    "Đặt lại mật khẩu thành công",
    `
      <p style="margin:0 0 12px;">Xin chào <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 12px;">Mật khẩu cho tài khoản <strong>${escapeHtml(params.to)}</strong> vừa được đặt lại thành công lúc <strong>${escapeHtml(timeStr)}</strong>.</p>
      <p style="margin:0;font-size:13.5px;color:#555555;">Bạn có thể đăng nhập lại ngay bằng mật khẩu mới. Nếu không phải bạn thực hiện thao tác này, hãy đổi mật khẩu ngay lập tức.</p>
    `
  );

  const text = [
    `Xin chào ${params.fullName || "bạn"},`,
    "",
    `Mật khẩu tài khoản ${params.to} vừa được đặt lại thành công lúc ${timeStr}.`,
    "Bạn có thể đăng nhập lại ngay bằng mật khẩu mới.",
  ].join("\n");

  await transporter.sendMail({
    from: cfg.from,
    to: params.to,
    subject: "[Đúng Việc] Mật khẩu của bạn đã được đặt lại thành công",
    text,
    html,
  });
}

export interface RejectionEmailTarget {
  to: string;
  candidateName: string;
  jobTitle: string;
  companyName: string;
  customMessage?: string | null;
}

function buildRejectionEmailPayload(target: RejectionEmailTarget) {
  const safeName = escapeHtml(target.candidateName || "bạn");
  const safeJob = escapeHtml(target.jobTitle || "vị trí tuyển dụng");
  const safeCompany = escapeHtml(target.companyName || "Quý công ty");
  const messageBody = renderRejectionMessage({
    template: target.customMessage,
    candidateName: target.candidateName,
    jobTitle: target.jobTitle,
    companyName: target.companyName,
  });

  const paragraphsHtml = messageBody
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 12px;">${escapeHtml(line)}</p>`)
    .join("");

  const html = wrapEmailLayout(
    "Thông báo kết quả xét duyệt hồ sơ",
    `
      <p style="margin:0 0 12px;">Xin chào <strong>${safeName}</strong>,</p>
      <div style="margin:12px 0 16px;padding:12px 14px;background:#F8FAFC;border-left:3px solid #306BD9;border-radius:8px;font-size:13.5px;color:#334155;">
        <div><strong>Vị trí ứng tuyển:</strong> ${safeJob}</div>
        <div style="margin-top:4px;"><strong>Doanh nghiệp:</strong> ${safeCompany}</div>
      </div>
      ${paragraphsHtml}
      <p style="margin:16px 0 0;font-size:13.5px;color:#555555;">Trân trọng,<br/><strong>Bộ phận Tuyển dụng — ${safeCompany}</strong></p>
    `,
    `Email này được gửi từ hệ thống tuyển dụng Đúng Việc thay mặt ${target.companyName || "nhà tuyển dụng"}.`
  );

  const text = [
    `Xin chào ${target.candidateName || "bạn"},`,
    "",
    `Vị trí ứng tuyển: ${target.jobTitle}`,
    `Doanh nghiệp: ${target.companyName}`,
    "",
    messageBody,
    "",
    `Trân trọng,`,
    `Bộ phận Tuyển dụng — ${target.companyName}`,
  ].join("\n");

  return {
    subject: `[Đúng Việc] Thông báo kết quả hồ sơ vị trí ${target.jobTitle}`,
    text,
    html,
  };
}

export async function sendApplicationRejectionEmail(
  target: RejectionEmailTarget
): Promise<void> {
  const { transporter, cfg } = createTransporter();
  const payload = buildRejectionEmailPayload(target);
  await transporter.sendMail({
    from: cfg.from,
    to: target.to,
    ...payload,
  });
}

/**
 * Gửi email từ chối theo từng sóng nhỏ (concurrency = 4) dùng chung 1 kết nối SMTP;
 * lỗi từng email không làm gián đoạn quá trình cập nhật DB.
 */
export async function sendBulkApplicationRejectionEmails(
  targets: RejectionEmailTarget[]
): Promise<{ sent: number; failed: number }> {
  if (targets.length === 0 || !isSmtpConfigured()) {
    return { sent: 0, failed: 0 };
  }
  const { transporter, cfg } = createTransporter();
  let sent = 0;
  let failed = 0;
  const waveSize = 4;

  for (let i = 0; i < targets.length; i += waveSize) {
    const wave = targets.slice(i, i + waveSize);
    const results = await Promise.allSettled(
      wave.map((target) => {
        const payload = buildRejectionEmailPayload(target);
        return transporter.sendMail({
          from: cfg.from,
          to: target.to,
          ...payload,
        });
      })
    );
    for (const r of results) {
      if (r.status === "fulfilled") sent += 1;
      else failed += 1;
    }
  }
  return { sent, failed };
}
