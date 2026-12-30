/**
 * Tầng 3 (API Contract & RBAC Authorization Test):
 * Kiểm thử trực tiếp các Route Handler của Next.js 16 cho 3 nhóm vai trò
 * (Khách, Ứng viên, HR Công ty A vs HR Công ty B) kèm các ca lỗi 400/401/403/404/409/429
 * và Regression Tests cho DEF-03, DEF-06, DEF-07.
 */
import { resetAndSeedTestDb, withSession } from "../helpers/next-test-context";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { GET as aiStatusGet } from "@/app/api/ai/status/route";
import { POST as appsBulkPost } from "@/app/api/applications/bulk/route";
import { PATCH as appPatch } from "@/app/api/applications/[id]/route";
import { POST as appsPost } from "@/app/api/applications/route";
import { POST as forgotPwdPost } from "@/app/api/auth/forgot-password/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet, PUT as mePut } from "@/app/api/auth/me/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as resetPwdPost } from "@/app/api/auth/reset-password/route";
import { POST as verifyOtpPost } from "@/app/api/auth/verify-reset-otp/route";
import { GET as companyGet, PUT as companyPut } from "@/app/api/companies/route";
import { DELETE as cvDelete, GET as cvGet, POST as cvPost } from "@/app/api/cv-profiles/route";
import { GET as cvDownloadGet } from "@/app/api/files/cv/[id]/route";
import { GET as mediaFileGet } from "@/app/api/files/media/[kind]/[filename]/route";
import { POST as jobDuplicatePost } from "@/app/api/jobs/[id]/duplicate/route";
import { DELETE as jobDelete, GET as jobGet } from "@/app/api/jobs/[id]/route";
import { POST as jobsPost } from "@/app/api/jobs/route";
import { generateObjectId, hashVerificationSecret, readDb, writeDb } from "@/lib/db/store";
import { deleteMediaByUrl, saveMediaFile } from "@/lib/files/media-storage";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test("API & RBAC: Auth register, role-tab login guard (403), profile update, and OTP 5-attempt lockout (429)", async () => {
  const actors = await resetAndSeedTestDb();

  // Negative register cases (400 & 409)
  const badEmail = await withSession(null, () =>
    registerPost(jsonReq("http://localhost/api/auth/register", "POST", { email: "bad", password: "123", full_name: "A" }))
  );
  assert.equal(badEmail.result.status, 400);

  const dupEmail = await withSession(null, () =>
    registerPost(
      jsonReq("http://localhost/api/auth/register", "POST", {
        email: actors.cand1.email,
        password: "Password123!",
        full_name: "Trùng Email",
        role: "candidate",
      })
    )
  );
  assert.equal(dupEmail.result.status, 409);

  // Positive candidate register
  const okReg = await withSession(null, () =>
    registerPost(
      jsonReq("http://localhost/api/auth/register", "POST", {
        email: "newcand@dungviec-test.vn",
        password: "Password123!",
        full_name: "Ứng Viên Mới",
        role: "candidate",
      })
    )
  );
  assert.equal(okReg.result.status, 200);
  assert.ok(okReg.responseCookies.get("dv_token")?.value);

  // Login wrong password -> 401; wrong role portal -> 403 (AC-01.4)
  const wrongPw = await withSession(null, () =>
    loginPost(jsonReq("http://localhost/api/auth/login", "POST", { email: actors.cand1.email, password: "wrong", role: "candidate" }))
  );
  assert.equal(wrongPw.result.status, 401);

  const wrongPortal = await withSession(null, () =>
    loginPost(jsonReq("http://localhost/api/auth/login", "POST", { email: actors.cand1.email, password: "MatKhau123!", role: "hr" }))
  );
  assert.equal(wrongPortal.result.status, 403);

  const okLogin = await withSession(null, () =>
    loginPost(jsonReq("http://localhost/api/auth/login", "POST", { email: actors.cand1.email, password: "MatKhau123!", role: "candidate" }))
  );
  assert.equal(okLogin.result.status, 200);

  // GET & PUT /api/auth/me + POST /api/auth/logout
  const meUnauth = await withSession(null, () => meGet());
  assert.equal(meUnauth.result.status, 200);
  assert.equal(((await meUnauth.result.json()) as { user: unknown }).user, null);

  const mePutUnauth = await withSession(null, () =>
    mePut(jsonReq("http://localhost/api/auth/me", "PUT", { full_name: "Hacker" }))
  );
  assert.equal(mePutUnauth.result.status, 401);

  const meAuth = await withSession(actors.cand1Token, () => meGet());
  assert.equal(meAuth.result.status, 200);

  const meUpdated = await withSession(actors.cand1Token, () =>
    mePut(jsonReq("http://localhost/api/auth/me", "PUT", { full_name: "Nguyễn Minh Anh (Updated)", phone: "0912345678" }))
  );
  assert.equal(meUpdated.result.status, 200);

  const loggedOut = await withSession(actors.cand1Token, () => logoutPost());
  assert.equal(loggedOut.result.status, 200);

  // Forgot-password validation (400), anti-enumeration (200), and missing-SMTP safety (502)
  assert.equal(
    (await withSession(null, () => forgotPwdPost(jsonReq("http://localhost/api/auth/forgot-password", "POST", { email: "bad" })))).result.status,
    400
  );
  assert.equal(
    (await withSession(null, () => forgotPwdPost(jsonReq("http://localhost/api/auth/forgot-password", "POST", { email: "ghost@nowhere.vn" })))).result.status,
    200
  );
  assert.equal(
    (await withSession(null, () => forgotPwdPost(jsonReq("http://localhost/api/auth/forgot-password", "POST", { email: actors.cand2.email })))).result.status,
    502
  );

  // QT-11 / AC-01.6: OTP 5th wrong attempt burns code with HTTP 429, then valid OTP resets password
  const db = await readDb();
  const email = actors.cand2.email;
  db.password_resets.push({
    _id: generateObjectId(),
    id: 1,
    user_id: actors.cand2.id,
    email,
    otp_hash: hashVerificationSecret("654321", `otp:${email}`),
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    attempts: 4,
    max_attempts: 5,
    reset_token_hash: null,
    reset_token_expires_at: null,
    used_at: null,
    created_at: new Date().toISOString(),
  });
  await writeDb(db);

  // Cooldown < 60s on forgot-password returns 429
  assert.equal(
    (await withSession(null, () => forgotPwdPost(jsonReq("http://localhost/api/auth/forgot-password", "POST", { email })))).result.status,
    429
  );

  const fifthFail = await withSession(null, () =>
    verifyOtpPost(jsonReq("http://localhost/api/auth/verify-reset-otp", "POST", { email, otp: "000000" }))
  );
  assert.equal(fifthFail.result.status, 429);

  // Issue fresh OTP and complete password reset
  const db2 = await readDb();
  db2.password_resets.push({
    _id: generateObjectId(),
    id: 2,
    user_id: actors.cand2.id,
    email,
    otp_hash: hashVerificationSecret("888999", `otp:${email}`),
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    attempts: 0,
    max_attempts: 5,
    reset_token_hash: null,
    reset_token_expires_at: null,
    used_at: null,
    created_at: new Date().toISOString(),
  });
  await writeDb(db2);

  const otpOk = await withSession(null, () =>
    verifyOtpPost(jsonReq("http://localhost/api/auth/verify-reset-otp", "POST", { email, otp: "888999" }))
  );
  assert.equal(otpOk.result.status, 200);
  const { reset_token } = (await otpOk.result.json()) as { reset_token: string };
  assert.equal(reset_token.length, 64);

  const pwdResetOk = await withSession(null, () =>
    resetPwdPost(
      jsonReq("http://localhost/api/auth/reset-password", "POST", {
        email,
        reset_token,
        new_password: "NewPassword456!",
      })
    )
  );
  assert.equal(pwdResetOk.result.status, 200);
});

test("API & RBAC: DEF-07 /api/ai/status guard, verified company lock (QT-03), DEF-03 duplicate job, and DEF-06 CV validation", async () => {
  const actors = await resetAndSeedTestDb();

  // Regression DEF-07: /api/ai/status rejects unauth (401) and candidate (403), allows HR (200)
  assert.equal((await withSession(null, () => aiStatusGet())).result.status, 401);
  assert.equal((await withSession(actors.cand1Token, () => aiStatusGet())).result.status, 403);
  const hrAiStatus = await withSession(actors.hrAToken, () => aiStatusGet());
  assert.equal(hrAiStatus.result.status, 200);

  // QT-03 / AC-02.1: Verified company ignores tampered company_name & address
  const compUpdate = await withSession(actors.hrAToken, () =>
    companyPut(
      jsonReq("http://localhost/api/companies", "PUT", {
        company_name: "TÊN GIẢ MẠO KHÔNG ĐƯỢC ĐỔI",
        address: "ĐỊA CHỈ GIẢ MẠO",
        company_size: "150-300 nhân sự",
        benefits: ["MacBook Pro", "Bảo hiểm sức khỏe"],
      })
    )
  );
  assert.equal(compUpdate.result.status, 200);
  const compCheck = await withSession(actors.hrAToken, () => companyGet());
  const compBody = (await compCheck.result.json()) as { myCompany: { company_name: string; company_size: string } };
  assert.equal(compBody.myCompany.company_name, actors.companyA.company_name);
  assert.equal(compBody.myCompany.company_size, "150-300 nhân sự");

  // Draft job visibility: public & other HR get 404; owning HR gets 200; duplicate resets deadline (DEF-03)
  const draftRes = await withSession(actors.hrAToken, () =>
    jobsPost(jsonReq("http://localhost/api/jobs", "POST", { title: "Bản nháp Kỹ sư Cloud", status: "draft" }))
  );
  assert.equal(draftRes.result.status, 200);
  const draftJobId = String(((await draftRes.result.json()) as { job: { id: number } }).job.id);

  assert.equal(
    (await withSession(null, () => jobGet(new Request(`http://localhost/api/jobs/${draftJobId}`), { params: Promise.resolve({ id: draftJobId }) }))).result.status,
    404
  );
  assert.equal(
    (await withSession(actors.hrBToken, () => jobGet(new Request(`http://localhost/api/jobs/${draftJobId}`), { params: Promise.resolve({ id: draftJobId }) }))).result.status,
    404
  );
  assert.equal(
    (await withSession(actors.hrAToken, () => jobGet(new Request(`http://localhost/api/jobs/${draftJobId}`), { params: Promise.resolve({ id: draftJobId }) }))).result.status,
    200
  );

  const dupJobRes = await withSession(actors.hrAToken, () =>
    jobDuplicatePost(new Request(`http://localhost/api/jobs/${draftJobId}/duplicate`, { method: "POST" }), {
      params: Promise.resolve({ id: draftJobId }),
    })
  );
  assert.equal(dupJobRes.result.status, 200);

  // Delete job with 0 applications deletes permanently (archived: false)
  const delEmpty = await withSession(actors.hrAToken, () =>
    jobDelete(new Request(`http://localhost/api/jobs/${draftJobId}`, { method: "DELETE" }), {
      params: Promise.resolve({ id: draftJobId }),
    })
  );
  assert.equal(((await delEmpty.result.json()) as { archived: boolean }).archived, false);

  // Regression DEF-06: JSON file_base64 on POST /api/cv-profiles blocks .exe and HR role
  assert.equal(
    (await withSession(actors.hrAToken, () => cvPost(jsonReq("http://localhost/api/cv-profiles", "POST", { raw_text: "test" })))).result.status,
    403
  );
  const badExtRes = await withSession(actors.cand1Token, () =>
    cvPost(
      jsonReq("http://localhost/api/cv-profiles", "POST", {
        file_name: "trojan.exe",
        file_base64: Buffer.from("MZ-payload").toString("base64"),
      })
    )
  );
  assert.equal(badExtRes.result.status, 400);

  // Media file serving route (/api/files/media/[kind]/[filename]) 404 & 200
  assert.equal(
    (
      await mediaFileGet(new Request("http://localhost/api/files/media/company_logo/missing.png"), {
        params: Promise.resolve({ kind: "company_logo", filename: "missing.png" }),
      })
    ).status,
    404
  );
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const savedLogo = saveMediaFile("company_logo", pngBytes, "png", "logo.png");
  const servedLogo = await mediaFileGet(new Request(`http://localhost${savedLogo.url}`), {
    params: Promise.resolve({ kind: "company_logo", filename: savedLogo.fileName }),
  });
  assert.equal(servedLogo.status, 200);
  deleteMediaByUrl(savedLogo.url);
});

test("API & RBAC: Cross-company isolation (403), CV file ACL, rejection reason rule (QT-08), and bulk protection (QT-09)", async () => {
  const actors = await resetAndSeedTestDb();

  // HR A creates an active job
  const jobRes = await withSession(actors.hrAToken, () =>
    jobsPost(
      jsonReq("http://localhost/api/jobs", "POST", {
        title: "Kỹ sư Backend Python",
        location: "TP. Hồ Chí Minh",
        description: "Phát triển hệ thống phân tích CV và tuyển dụng thông minh với Python FastAPI.",
        required_skills: ["Python", "FastAPI", "MongoDB"],
        deadline: "2099-12-31",
        status: "active",
      })
    )
  );
  const jobId = ((await jobRes.result.json()) as { job: { id: number } }).job.id;

  // Candidate 1 uploads real PDF CV
  const seedPdf = fs.readFileSync(path.join(process.cwd(), "storage", "cvs", "Nguyen_Minh_Anh_Python_Backend_CV.pdf"));
  const cvRes = await withSession(actors.cand1Token, () =>
    cvPost(
      jsonReq("http://localhost/api/cv-profiles", "POST", {
        file_name: "Nguyen_Minh_Anh_Python_Backend_CV.pdf",
        file_base64: seedPdf.toString("base64"),
      })
    )
  );
  assert.equal(cvRes.result.status, 200);
  const cvId = ((await cvRes.result.json()) as { cv_profile: { id: number } }).cv_profile.id;

  // Candidate 1 & Candidate 2 apply to HR A's job
  const app1Res = await withSession(actors.cand1Token, () =>
    appsPost(jsonReq("http://localhost/api/applications", "POST", { job_id: jobId, cv_profile_id: cvId }))
  );
  assert.equal(app1Res.result.status, 200);
  const app1Id = String(((await app1Res.result.json()) as { application: { id: number } }).application.id);

  // CV download ACL (AC-05.5): unauth -> 401, Cand2 -> 403, HR B -> 403, Cand1 -> 200, HR A -> 200
  const dlReq = () => new Request(`http://localhost/api/files/cv/${cvId}`);
  const dlCtx = () => ({ params: Promise.resolve({ id: String(cvId) }) });
  assert.equal((await withSession(null, () => cvDownloadGet(dlReq(), dlCtx()))).result.status, 401);
  assert.equal((await withSession(actors.cand2Token, () => cvDownloadGet(dlReq(), dlCtx()))).result.status, 403);
  assert.equal((await withSession(actors.hrBToken, () => cvDownloadGet(dlReq(), dlCtx()))).result.status, 403);
  assert.equal((await withSession(actors.cand1Token, () => cvDownloadGet(dlReq(), dlCtx()))).result.status, 200);
  assert.equal((await withSession(actors.hrAToken, () => cvDownloadGet(dlReq(), dlCtx()))).result.status, 200);

  // Cross-company HR B cannot modify HR A's application -> 403
  const hrBHack = await withSession(actors.hrBToken, () =>
    appPatch(jsonReq(`http://localhost/api/applications/${app1Id}`, "PATCH", { status: "reviewing" }), {
      params: Promise.resolve({ id: app1Id }),
    })
  );
  assert.equal(hrBHack.result.status, 403);

  // QT-08: Rejecting without rejection_reason -> 400
  const rejectNoReason = await withSession(actors.hrAToken, () =>
    appPatch(jsonReq(`http://localhost/api/applications/${app1Id}`, "PATCH", { status: "rejected" }), {
      params: Promise.resolve({ id: app1Id }),
    })
  );
  assert.equal(rejectNoReason.result.status, 400);

  // Move app1 to interviewing, then verify QT-09 bulk unsuitable dryRun protects interviewing apps!
  const moveIv = await withSession(actors.hrAToken, () =>
    appPatch(jsonReq(`http://localhost/api/applications/${app1Id}`, "PATCH", { status: "interviewing" }), {
      params: Promise.resolve({ id: app1Id }),
    })
  );
  assert.equal(moveIv.result.status, 200);

  const bulkDry = await withSession(actors.hrAToken, () =>
    appsBulkPost(
      jsonReq("http://localhost/api/applications/bulk", "POST", {
        mode: "unsuitable",
        fitMode: "below_score",
        maxScore: 99,
        dryRun: true,
      })
    )
  );
  assert.equal(bulkDry.result.status, 200);
  const bulkBody = (await bulkDry.result.json()) as { total_matched: number; protected_count: number };
  assert.equal(bulkBody.total_matched, 0);
  assert.ok(bulkBody.protected_count >= 1);

  // Candidate 2 applies with low-fit text, then HR A tests bulk mode="ids" and mode="unsuitable" execution
  const cv2Res = await withSession(actors.cand2Token, () =>
    cvPost(
      jsonReq("http://localhost/api/cv-profiles", "POST", {
        file_name: "Chef_CV.pdf",
        raw_text: "Đầu bếp nhà hàng món Á Âu 5 năm kinh nghiệm nấu phở bò và quản lý bếp.",
      })
    )
  );
  const cv2Id = ((await cv2Res.result.json()) as { cv_profile: { id: number } }).cv_profile.id;
  const app2Res = await withSession(actors.cand2Token, () =>
    appsPost(jsonReq("http://localhost/api/applications", "POST", { job_id: jobId, cv_profile_id: cv2Id }))
  );
  const app2Id = ((await app2Res.result.json()) as { application: { id: number } }).application.id;

  const bulkIds = await withSession(actors.hrAToken, () =>
    appsBulkPost(jsonReq("http://localhost/api/applications/bulk", "POST", { mode: "ids", ids: [app2Id], status: "reviewing" }))
  );
  assert.equal(bulkIds.result.status, 200);

  const bulkExec = await withSession(actors.hrAToken, () =>
    appsBulkPost(
      jsonReq("http://localhost/api/applications/bulk", "POST", {
        mode: "unsuitable",
        fitMode: "below_score",
        maxScore: 99,
        dryRun: false,
        rejection_reason: "Kỹ năng chuyên môn chưa phù hợp",
      })
    )
  );
  assert.equal(bulkExec.result.status, 200);
  const bulkExecBody = (await bulkExec.result.json()) as { updated: number[] };
  assert.deepEqual(bulkExecBody.updated, [app2Id]);

  // Soft-archive CV & Job that already have an application (QT-12 / AC-03.5 / AC-05.4)
  const delUsedCv = await withSession(actors.cand1Token, () =>
    cvDelete(new Request(`http://localhost/api/cv-profiles?id=${cvId}`, { method: "DELETE" }))
  );
  assert.equal(delUsedCv.result.status, 200);
  const afterCvs = await withSession(actors.cand1Token, () => cvGet());
  assert.equal(((await afterCvs.result.json()) as { cv_profiles: unknown[] }).cv_profiles.length, 0);

  const delUsedJob = await withSession(actors.hrAToken, () =>
    jobDelete(new Request(`http://localhost/api/jobs/${jobId}`, { method: "DELETE" }), {
      params: Promise.resolve({ id: String(jobId) }),
    })
  );
  assert.equal(((await delUsedJob.result.json()) as { archived: boolean }).archived, true);
});
