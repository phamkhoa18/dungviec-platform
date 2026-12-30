import assert from "node:assert/strict";
import test from "node:test";

process.env.JWT_SECRET = "unit-test-only-placeholder-key-2026";

import { FIT_ORDER, GOOD_THRESHOLD, POTENTIAL_THRESHOLD } from "@/lib/ai-thresholds";
import {
  hashPassword,
  hashVerificationSecret,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  verifyVerificationSecret,
} from "@/lib/db/store";
import { detectImageType, isMediaKind } from "@/lib/files/media-storage";
import { formatSalary, parseJobInput } from "@/lib/hr/job-input";
import {
  canHrTransition,
  normalizeStatus,
  renderRejectionMessage,
} from "@/lib/recruitment/status";
import { isDemoOrSyntheticCandidateEmail } from "@/lib/services/mail-service";

test("QT-04 thresholds remain aligned with AI scoring contract", () => {
  assert.equal(GOOD_THRESHOLD, 70);
  assert.equal(POTENTIAL_THRESHOLD, 50);
  assert.deepEqual(FIT_ORDER, ["Good Fit", "Potential Fit", "No Fit"]);
});

test("Recruitment status transitions enforce HR state machine", () => {
  assert.equal(normalizeStatus("shortlisted"), "interviewing");
  assert.equal(normalizeStatus("unknown-value"), "pending");
  assert.equal(canHrTransition("pending", "reviewing"), true);
  assert.equal(canHrTransition("reviewing", "interviewing"), true);
  assert.equal(canHrTransition("offered", "accepted"), true);
  assert.equal(canHrTransition("withdrawn", "accepted"), false);
  assert.equal(canHrTransition("pending", "accepted"), false);

  const msg = renderRejectionMessage({
    candidateName: "Nguyễn Minh Anh",
    jobTitle: "Backend Python",
    companyName: "Đúng Việc Tech",
  });
  assert.match(msg, /Nguyễn Minh Anh/);
  assert.match(msg, /Backend Python/);
  assert.match(msg, /Đúng Việc Tech/);
});

test("Job input parser validates salary bounds, vacancies, and active requirements", () => {
  assert.equal(formatSalary(15, 25, false), "15 - 25 triệu");
  assert.equal(formatSalary(15, 25, true), "Thỏa thuận");

  const invalidSalary = parseJobInput({
    title: "Kỹ sư Backend Python",
    location: "TP. Hồ Chí Minh",
    description: "Phát triển hệ thống microservices với FastAPI và MongoDB.",
    required_skills: ["Python", "FastAPI"],
    salary_min: 30,
    salary_max: 20,
    deadline: "2099-12-31",
    status: "active",
  });
  assert.equal(invalidSalary.ok, false);

  const invalidVacancies = parseJobInput({
    title: "Kỹ sư Backend Python",
    vacancies: 999,
    status: "draft",
  });
  assert.equal(invalidVacancies.ok, false);

  const validActive = parseJobInput({
    title: "Kỹ sư Backend Python",
    location: "TP. Hồ Chí Minh",
    description: "Phát triển dịch vụ phân tích CV và chấm điểm mức độ phù hợp.",
    requirements: "Tối thiểu 1 năm kinh nghiệm làm việc với Python và Docker.",
    required_skills: "Python, FastAPI, Docker",
    salary_min: 18,
    salary_max: 28,
    vacancies: 3,
    deadline: "2099-12-31",
    status: "active",
  });
  assert.equal(validActive.ok, true);
  if (validActive.ok) {
    assert.deepEqual(validActive.patch.required_skills, ["Python", "FastAPI", "Docker"]);
    assert.equal(validActive.patch.salary_range, "18 - 28 triệu");
    assert.ok(validActive.patch.jd_text?.includes("Python"));
  }
});

test("Media magic-byte check accepts PNG/JPEG and blocks disguised SVG", () => {
  assert.equal(isMediaKind("avatar"), true);
  assert.equal(isMediaKind("invalid_kind"), false);

  const pngBuf = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  assert.deepEqual(detectImageType(pngBuf), { ext: "png", mime: "image/png" });

  const jpgBuf = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);
  assert.deepEqual(detectImageType(jpgBuf), { ext: "jpg", mime: "image/jpeg" });

  const fakeSvg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>", "utf-8");
  assert.equal(detectImageType(fakeSvg), null);
});

test("Session HMAC signing, password hashing, and demo email guard work deterministically", () => {
  const pwHash = hashPassword("MatKhauAnToan123!");
  assert.equal(verifyPassword("MatKhauAnToan123!", pwHash), true);
  assert.equal(verifyPassword("SaiMatKhau", pwHash), false);

  const token = signSessionToken({
    userId: 101,
    userObjectId: "671a00000000000000000101",
    email: "candidate@dungviec.vn",
    role: "candidate",
    fullName: "Phạm Đăng Khoa",
  });
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified?.userId, 101);
  assert.equal(verified?.role, "candidate");

  const tampered = `${token.slice(0, -4)}abcd`;
  assert.equal(verifySessionToken(tampered), null);

  const otpHash = hashVerificationSecret("482910", "pwd-reset");
  assert.equal(verifyVerificationSecret("482910", otpHash, "pwd-reset"), true);
  assert.equal(verifyVerificationSecret("482910", otpHash, "wrong-scope"), false);

  assert.equal(
    isDemoOrSyntheticCandidateEmail({ email: "user12@ungvien.vn" }),
    true
  );
  assert.equal(
    isDemoOrSyntheticCandidateEmail({
      email: "real.person@company.vn",
      cvFileName: "CV_015_VI_Vu_Tuan_Anh.pdf",
    }),
    true
  );
  assert.equal(
    isDemoOrSyntheticCandidateEmail({
      email: "ungvien.that@company.vn",
      cvFileName: "ab12cd34_CV_Ung_Vien.pdf",
    }),
    false
  );
});
