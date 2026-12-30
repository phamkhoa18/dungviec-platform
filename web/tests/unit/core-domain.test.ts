/**
 * Tầng 1 (Unit Test): Kiểm thử đơn vị toàn bộ mô-đun nghiệp vụ cốt lõi phía Web
 * Bao phủ ca thuận (Positive), ca lỗi (Negative) và ca biên (Boundary) cho UC-01..UC-10 & QT-01..QT-12.
 */
import "../helpers/next-test-context";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { FIT_META, FIT_ORDER, GOOD_THRESHOLD, POTENTIAL_THRESHOLD } from "@/lib/ai-thresholds";
import {
  checkResendCooldownSec,
  findLatestUnusedReset,
  invalidateActivePasswordResets,
  isValidEmail,
  MAX_OTP_ATTEMPTS,
  normalizeEmail,
  pruneStalePasswordResets,
} from "@/lib/auth/password-reset";
import {
  computeJdHash,
  generateObjectId,
  hashPassword,
  hashVerificationSecret,
  signSessionToken,
  slugifyVietnamese,
  verifyPassword,
  verifySessionToken,
  verifyVerificationSecret,
} from "@/lib/db/store";
import type { DatabaseDocument, InterviewRecord, JobRecord } from "@/lib/db/types";
import { cvFileUrl, resolveCvDiskPath, saveCvFile } from "@/lib/files/cv-storage";
import {
  deleteMediaByUrl,
  detectImageType,
  isMediaKind,
  mimeForFilename,
  resolveMediaDiskPath,
  saveMediaFile,
  validateMediaUrl,
} from "@/lib/files/media-storage";
import { buildIcs, findConflict, formatVnDateTime, parseInterviewInput } from "@/lib/hr/interviews";
import { formatSalary, parseJobInput } from "@/lib/hr/job-input";
import { categorySlugOf, isPubliclyOpen, relativePosted, toPublicJob } from "@/lib/jobs/public-jobs";
import { cvFieldsFromParsed, cvTextForScoring, extractionLabel } from "@/lib/profile/cv-record";
import { finalizeProfile, getOrCreateProfile, sanitize } from "@/lib/profile/profile-server";
import {
  computeCompleteness,
  computeExperienceMonths,
  formatMonths,
  formatPeriod,
  newProfileShell,
} from "@/lib/profile/profile-utils";
import {
  canHrTransition,
  isDeadlinePassed,
  normalizeStatus,
  renderRejectionMessage,
  vnToday,
} from "@/lib/recruitment/status";
import { LocationService } from "@/lib/services/location-service";
import {
  isDemoOrSyntheticCandidateEmail,
  isSmtpConfigured,
  sendBulkApplicationRejectionEmails,
} from "@/lib/services/mail-service";
import { TaxLookupError, TaxLookupService } from "@/lib/services/tax-lookup";
import { normalizeTaxCode } from "@/lib/services/tax-types";
import { TtlCache } from "@/lib/services/ttl-cache";
import { matchesSearchQuery, removeVietnameseTones } from "@/lib/utils";

test("TC-01..TC-10 (UC-01): Email, OTP cooldown, tax code validation, and TaxLookupService states", async () => {
  assert.equal(normalizeEmail("  Khoa.Dev@HCMUTE.edu.vn "), "khoa.dev@hcmute.edu.vn");
  assert.equal(isValidEmail("khoa@hcmute.edu.vn"), true);
  assert.equal(isValidEmail("bad-email"), false);
  assert.equal(MAX_OTP_ATTEMPTS, 5);

  const now = Date.now();
  const mockDb = {
    password_resets: [
      {
        _id: "1",
        id: 1,
        email: "old@test.vn",
        otp_hash: "h",
        expires_at: new Date(now + 60000).toISOString(),
        attempts: 0,
        max_attempts: 5,
        reset_token_hash: null,
        reset_token_expires_at: null,
        used_at: null,
        created_at: new Date(now - 30 * 3600 * 1000).toISOString(),
      },
      {
        _id: "2",
        id: 2,
        email: "active@test.vn",
        otp_hash: "h2",
        expires_at: new Date(now + 60000).toISOString(),
        attempts: 0,
        max_attempts: 5,
        reset_token_hash: null,
        reset_token_expires_at: null,
        used_at: null,
        created_at: new Date(now - 15 * 1000).toISOString(),
      },
    ],
  } as unknown as DatabaseDocument;

  pruneStalePasswordResets(mockDb, now);
  assert.equal(mockDb.password_resets.length, 1);
  assert.ok(checkResendCooldownSec(mockDb, "active@test.vn", now) >= 40);
  assert.equal(checkResendCooldownSec(mockDb, "active@test.vn", now + 65_000), 0);
  assert.equal(findLatestUnusedReset(mockDb, "active@test.vn")?.id, 2);

  invalidateActivePasswordResets(mockDb, "active@test.vn");
  assert.equal(findLatestUnusedReset(mockDb, "active@test.vn"), null);

  // Tax code normalization & TaxLookupService positive + negative branches (QT-03)
  assert.equal(normalizeTaxCode("0312 345 678"), "0312345678");
  assert.equal(normalizeTaxCode("0312345678001"), "0312345678-001");
  assert.equal(normalizeTaxCode("12345"), null);
  assert.equal(normalizeTaxCode("03123abc78"), null);

  const taxSvc = new TaxLookupService({
    name: "stub-vietqr",
    async lookup(code: string) {
      if (code === "0399999991") {
        return {
          id: code,
          name: "CÔNG TY TNHH PHẦN MỀM TEST ACTIVE",
          shortName: "TEST ACTIVE",
          address: "Phường Hiệp Phú, TP Thủ Đức, Thành phố Hồ Chí Minh",
          status: "NNT đang hoạt động (đã được cấp GCN ĐKT)",
        };
      }
      if (code === "0399999992") {
        return {
          id: code,
          name: "CÔNG TY NGỪNG HOẠT ĐỘNG",
          shortName: null,
          address: "Quận 1, TP.HCM",
          status: "NNT ngừng hoạt động",
        };
      }
      return null;
    },
  });

  const activeComp = await taxSvc.lookup("0399999991", true);
  assert.equal(activeComp.isActive, true);
  assert.equal(activeComp.taxCode, "0399999991");

  await assert.rejects(
    () => taxSvc.lookup("invalid", true),
    (err: unknown) => err instanceof TaxLookupError && err.httpStatus === 400
  );
  await assert.rejects(
    () => taxSvc.lookup("0399999999", true),
    (err: unknown) => err instanceof TaxLookupError && err.httpStatus === 404
  );
  await assert.rejects(
    () => taxSvc.lookup("0399999992", true),
    (err: unknown) => err instanceof TaxLookupError && err.httpStatus === 422
  );
});

test("TC-12..TC-15 (UC-02) & TC-32..TC-34 (UC-05): Media magic bytes and CV path-traversal safety", () => {
  assert.equal(isMediaKind("company_logo"), true);
  assert.equal(isMediaKind("company_cover"), true);
  assert.equal(isMediaKind("banner_hack"), false);
  assert.equal(mimeForFilename("avatar.png"), "image/png");
  assert.equal(mimeForFilename("logo.webp"), "image/webp");
  assert.equal(mimeForFilename("photo.jpg"), "image/jpeg");

  const webpBuf = Buffer.concat([
    Buffer.from("RIFF", "ascii"),
    Buffer.from([0x24, 0x00, 0x00, 0x00]),
    Buffer.from("WEBP", "ascii"),
    Buffer.from([0x56, 0x50, 0x38, 0x20]),
  ]);
  assert.deepEqual(detectImageType(webpBuf), { ext: "webp", mime: "image/webp" });
  assert.equal(detectImageType(Buffer.from("short")), null);
  assert.equal(detectImageType(Buffer.from("<svg><script>alert(1)</script></svg>")), null);

  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  assert.deepEqual(detectImageType(pngHeader), { ext: "png", mime: "image/png" });
  const jpgHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.deepEqual(detectImageType(jpgHeader), { ext: "jpg", mime: "image/jpeg" });

  assert.equal(validateMediaUrl(null).ok, true);
  assert.equal(validateMediaUrl("/api/files/media/company_logo/abc.png").ok, true);
  assert.equal(validateMediaUrl("/api/files/media/../secret").ok, false);
  assert.equal(validateMediaUrl("javascript:alert(1)").ok, false);
  assert.equal(validateMediaUrl("https://dungviec.vincode.xyz/logo.png").ok, true);

  const savedMedia = saveMediaFile("company_logo", pngHeader, "png", "Brand Logo.png");
  assert.ok(resolveMediaDiskPath("company_logo", savedMedia.fileName));
  assert.equal(resolveMediaDiskPath("company_logo", "../hack.png"), null);
  deleteMediaByUrl(savedMedia.url);
  assert.equal(resolveMediaDiskPath("company_logo", savedMedia.fileName), null);

  // CV storage save & path traversal guard
  assert.equal(cvFileUrl(42), "/api/files/cv/42");
  assert.equal(resolveCvDiskPath({ file_path: "../../etc/passwd" }), null);
  assert.equal(resolveCvDiskPath({ file_path: "storage/cvs/../../package.json" }), null);

  const saved = saveCvFile(Buffer.from("%PDF-1.4 unit test cv"), "Unit_Test_CV.pdf");
  const resolved = resolveCvDiskPath(saved);
  assert.ok(resolved && fs.existsSync(resolved));
  if (resolved) fs.unlinkSync(resolved);
});

test("TC-16..TC-28 (UC-03 & UC-04): Job input rules, deadlines, Vietnamese search, and public mapping", () => {
  assert.equal(formatSalary(null, 30, false), "Đến 30 triệu");
  assert.equal(formatSalary(20, null, false), "Từ 20 triệu");
  assert.equal(formatSalary(null, null, false), "Thỏa thuận");
  assert.match(vnToday(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(isDeadlinePassed("2020-01-01"), true);
  assert.equal(isDeadlinePassed("2099-12-31"), false);

  // Draft requires only title >= 3
  const draftOk = parseJobInput({ title: "Nháp Backend", status: "draft" });
  assert.equal(draftOk.ok, true);

  // Negative cases on active jobs
  assert.equal(parseJobInput({ title: "AB", status: "draft" }).ok, false);
  assert.equal(
    parseJobInput({
      title: "Kỹ sư Python",
      location: "TP.HCM",
      description: "Quá ngắn",
      required_skills: ["Python"],
      deadline: "2099-12-31",
      status: "active",
    }).ok,
    false
  );
  assert.equal(
    parseJobInput({
      title: "Kỹ sư Python",
      location: "TP.HCM",
      description: "Phát triển hệ thống phân tích CV ứng dụng trí tuệ nhân tạo.",
      required_skills: ["Python"],
      deadline: "2020-01-01",
      status: "active",
    }).ok,
    false
  );

  // Vietnamese tone-insensitive multi-token search & location fallback
  assert.equal(removeVietnameseTones("Đúng Việc Kỹ Sư"), "dung viec ky su");
  assert.equal(
    matchesSearchQuery("python sai gon", "Kỹ sư Backend Python", "Làm việc tại TP. Hồ Chí Minh"),
    true
  );
  assert.equal(
    matchesSearchQuery("java da nang", "Kỹ sư Backend Python", "TP. Hồ Chí Minh"),
    false
  );

  const sampleJob = {
    _id: generateObjectId(),
    id: 10,
    company_id: 1,
    hr_user_id: 1,
    title: "Kỹ sư AI & Dữ liệu",
    slug: slugifyVietnamese("Kỹ sư AI & Dữ liệu"),
    job_category: "Dữ liệu & AI",
    category_slug: null,
    description: "- Xây dựng pipeline BGE-M3\n- Tối ưu OCR tiếng Việt",
    requirements: "- Thành thạo Python, PyTorch",
    benefits: "- Lương thưởng tháng 13",
    jd_text: "Xây dựng pipeline BGE-M3 Thành thạo Python PyTorch",
    required_skills: ["Python", "PyTorch"],
    location: "TP. Hồ Chí Minh",
    work_address: null,
    salary_range: "25 - 40 triệu",
    salary_min: 25,
    salary_max: 40,
    salary_negotiable: false,
    experience_required: "2 năm",
    employment_type: "Toàn thời gian",
    deadline: "2099-12-31",
    status: "active",
    view_count: 5,
    created_at: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  } as JobRecord;

  const hash1 = computeJdHash(sampleJob);
  const hash2 = computeJdHash({ ...sampleJob, required_skills: ["Python", "PyTorch", "Docker"] });
  assert.notEqual(hash1, hash2);
  assert.equal(categorySlugOf(sampleJob), "du-lieu-ai");
  assert.equal(isPubliclyOpen(sampleJob), true);
  assert.match(relativePosted(sampleJob.created_at), /giờ trước/);
  const pub = toPublicJob(sampleJob, null);
  assert.equal(pub.city, "TP.HCM");
  assert.equal(pub.salaryMax, 40);
});

test("TC-29..TC-30 (UC-05) & DEF-01: Profile sanitization, XSS link blocking, and experience union", () => {
  const shell = newProfileShell(3, "671a00000000000000000003", 1, "671c00000000000000000001");
  const links = sanitize.links({
    linkedin: "https://linkedin.com/in/khoa",
    github: "javascript:alert(1)",
    portfolio: "data:text/html,<h1>xss</h1>",
    other: ["https://dungviec.vincode.xyz", "vbscript:msgbox"],
  });
  assert.equal(links.linkedin, "https://linkedin.com/in/khoa");
  assert.equal(links.github, null);
  assert.equal(links.portfolio, null);
  assert.deepEqual(links.other, ["https://dungviec.vincode.xyz"]);

  shell.headline = "Python Backend Engineer";
  shell.city = "TP. Hồ Chí Minh";
  shell.date_of_birth = "2002-05-18";
  shell.summary = "Kỹ sư phát triển hệ thống web và AI.";
  shell.skills = sanitize.skills([
    { name: "Python", type: "hard" },
    { name: "FastAPI", type: "hard" },
    { name: "Docker", type: "hard" },
  ]);
  shell.experiences = sanitize.experiences([
    { company: "Công ty A", position: "Junior Dev", start: "2022-01", end: "2023-06", is_current: false },
    { company: "Công ty B", position: "Mid Dev", start: "2023-03", end: "2024-02", is_current: false },
  ]);
  shell.educations = sanitize.educations([
    { school: "ĐH Sư phạm Kỹ thuật TP.HCM", major: "Công nghệ Phần mềm", start: "2020", end: "2024", gpa: "3.5" },
  ]);
  shell.projects = sanitize.projects([{ name: "Đúng Việc Platform", description: "AI Recruitment" }]);
  shell.certifications = sanitize.certifications([{ name: "TOEIC", score: "850", year: "2024" }]);
  shell.languages = sanitize.languages([{ language: "Tiếng Anh", level: "Thành thạo" }]);

  finalizeProfile(shell);
  // 2022-01..2023-06 merged with overlapping 2023-03..2024-02 = 26 months (not 30!)
  assert.equal(computeExperienceMonths(shell.experiences), 26);
  assert.equal(shell.total_experience_months, 26);
  assert.equal(formatMonths(26), "2 năm 2 tháng");
  assert.match(formatPeriod("2022-01", null, true), /01\/2022/);

  const comp = computeCompleteness(shell, { full_name: "Phạm Đăng Khoa", phone: "0901234567" }, true);
  assert.equal(comp.percent, 100);
  assert.equal(comp.missing.length, 0);

  const dbStub = { counters: {}, candidate_profiles: [] } as unknown as DatabaseDocument;
  const created = getOrCreateProfile(dbStub, {
    _id: "671a00000000000000000003",
    id: 3,
    email: "a@b.vn",
    password_hash: "h",
    full_name: "Test",
    phone: null,
    role: "candidate",
    avatar_url: null,
    created_at: "",
    updated_at: "",
  });
  assert.equal(created.user_id, 3);

  // DEF-01 regression: cvTextForScoring returns full raw_text
  const cvFields = cvFieldsFromParsed({
    status: "ok",
    file_name: "cv.pdf",
    file_type: "pdf",
    file_size_bytes: 1200,
    raw_text: "Toàn văn hồ sơ ứng viên Python FastAPI MongoDB Docker",
    ocr_required: false,
    two_column_detected: true,
    extraction_method: "pymupdf_layout_2col",
    extracted_skills: ["Python", "FastAPI"],
  });
  const fakeCv = { ...cvFields, id: 1 } as never;
  assert.equal(extractionLabel(fakeCv), "Bố cục 2 cột");
  assert.equal(cvTextForScoring(fakeCv), "Toàn văn hồ sơ ứng viên Python FastAPI MongoDB Docker");
});

test("TC-63..TC-67 (UC-10) & QT-04/QT-10: Thresholds, state machine, interview conflict, ICS, TTL cache", async () => {
  assert.equal(GOOD_THRESHOLD, 70);
  assert.equal(POTENTIAL_THRESHOLD, 50);
  assert.deepEqual(FIT_ORDER, ["Good Fit", "Potential Fit", "No Fit"]);
  assert.equal(FIT_META["Good Fit"].label, "Rất phù hợp");

  assert.equal(normalizeStatus("shortlisted"), "interviewing");
  assert.equal(canHrTransition("pending", "reviewing"), true);
  assert.equal(canHrTransition("pending", "accepted"), false);
  assert.equal(canHrTransition("withdrawn", "reviewing"), false);
  assert.match(
    renderRejectionMessage({ candidateName: "Khoa", jobTitle: "Backend", companyName: "Vincode" }),
    /Khoa.*Backend.*Vincode/
  );

  // Interview input boundaries (15..480 minutes, future date, required location/link)
  const futureIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  assert.equal(parseInterviewInput({ scheduled_at: "2020-01-01T09:00:00Z", duration_min: 60, location: "https://meet.google.com/abc" }).ok, false);
  assert.equal(parseInterviewInput({ scheduled_at: futureIso, duration_min: 10, location: "https://meet.google.com/abc" }).ok, false);
  assert.equal(parseInterviewInput({ scheduled_at: futureIso, duration_min: 600, location: "https://meet.google.com/abc" }).ok, false);
  assert.equal(parseInterviewInput({ scheduled_at: futureIso, duration_min: 45, mode: "online", location: "" }).ok, false);

  const validIv = parseInterviewInput({
    scheduled_at: futureIso,
    duration_min: 45,
    mode: "online",
    location: "https://meet.google.com/xyz-123",
    interviewer: "ThS. Phong",
  });
  assert.equal(validIv.ok, true);

  const existingIv: InterviewRecord = {
    _id: "iv1",
    id: 1,
    application_id: 10,
    job_id: 1,
    candidate_id: 3,
    hr_user_id: 1,
    round: 1,
    scheduled_at: futureIso,
    duration_min: 60,
    mode: "online",
    location: "https://meet.google.com/room-1",
    interviewer: "HR A",
    message: null,
    status: "scheduled",
    candidate_response: "pending",
    candidate_note: null,
    feedback: null,
    created_at: futureIso,
    updated_at: futureIso,
  };
  const dbWithIv = { interviews: [existingIv] } as unknown as DatabaseDocument;
  const overlapIso = new Date(new Date(futureIso).getTime() + 30 * 60000).toISOString();
  const nonOverlapIso = new Date(new Date(futureIso).getTime() + 90 * 60000).toISOString();
  assert.equal(findConflict(dbWithIv, 1, overlapIso, 45)?.id, 1);
  assert.equal(findConflict(dbWithIv, 1, nonOverlapIso, 45), null);
  assert.equal(findConflict(dbWithIv, 2, overlapIso, 45), null);

  assert.ok(formatVnDateTime(futureIso).length > 5);
  const ics = buildIcs(existingIv, "Phỏng vấn Backend", "Trao đổi kiến trúc hệ thống, mang theo laptop");
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /TRIGGER:-PT30M/);

  // TtlCache hit & expiration + LocationService fallback resilience
  const cache = new TtlCache<string>("unit_ttl_test", 15);
  cache.set("k", "v");
  assert.equal(cache.get("k"), "v");
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(cache.get("k"), undefined);

  (globalThis as Record<string, unknown>).__dungviec_cache_provinces = new Map();
  const locSvc = new LocationService([
    {
      name: "failing-provider",
      async provinces() {
        throw new Error("network down");
      },
    },
  ]);
  const fallbackProvs = await locSvc.provinces();
  assert.equal(fallbackProvs.source, "fallback");
  assert.ok(fallbackProvs.provinces.length >= 30);

  // Auth cryptographic helpers & synthetic email guard
  const h = hashPassword("Secret123!");
  assert.equal(verifyPassword("Secret123!", h), true);
  assert.equal(verifyPassword("Wrong", h), false);
  const tok = signSessionToken({
    userId: 9,
    userObjectId: "671a00000000000000000009",
    email: "u@dungviec.vn",
    role: "candidate",
    fullName: "Ứng Viên",
  });
  assert.equal(verifySessionToken(tok)?.userId, 9);
  assert.equal(verifySessionToken(`${tok}tamper`), null);
  const otpH = hashVerificationSecret("123456", "otp:u@dungviec.vn");
  assert.equal(verifyVerificationSecret("123456", otpH, "otp:u@dungviec.vn"), true);
  assert.equal(isDemoOrSyntheticCandidateEmail({ email: "demo@ungvien.vn" }), true);
  assert.equal(isDemoOrSyntheticCandidateEmail({ email: "real.person@company.vn" }), false);
  assert.equal(isDemoOrSyntheticCandidateEmail({ email: "a@b.vn", cvFileName: "CV_012_Backend.pdf" }), true);
  assert.equal(isSmtpConfigured(), false);
  assert.deepEqual(
    await sendBulkApplicationRejectionEmails([
      { to: "demo@ungvien.vn", candidateName: "A", jobTitle: "Dev", companyName: "Co" },
    ]),
    { sent: 0, failed: 0 }
  );
});
