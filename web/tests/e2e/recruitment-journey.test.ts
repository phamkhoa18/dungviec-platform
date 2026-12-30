/**
 * Tầng 4 (E2E / Full Recruitment Workflow Test):
 * Kiểm thử luồng đầu-cuối xuyên suốt hành trình nghiệp vụ thực tế (khớp Tuần 13 - 15):
 * HR đăng tin -> Ứng viên tìm việc, cập nhật hồ sơ, tải CV PDF thật & nộp đơn -> AI BGE-M3 chấm điểm
 * -> Ẩn dữ liệu nội bộ HR với Ứng viên (QT-05) -> HR sửa JD báo stale_count & chấm lại (rescore-all)
 * -> HR lọc bảng xếp hạng (DEF-02), đặt lịch phỏng vấn & chặn trùng giờ (409)
 * -> Ứng viên xác nhận lịch & tải tệp .ics -> HR chấm phiếu phỏng vấn, chuyển Trúng tuyển, xuất CSV & xem thống kê.
 */
import { resetAndSeedTestDb, withSession } from "../helpers/next-test-context";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { GET as appsExportGet } from "@/app/api/applications/export/route";
import { DELETE as noteDelete, GET as notesGet, POST as notePost } from "@/app/api/applications/[id]/notes/route";
import { GET as appDetailGet, PATCH as appDetailPatch, POST as appRescorePost } from "@/app/api/applications/[id]/route";
import { GET as appsGet, POST as appsPost } from "@/app/api/applications/route";
import { GET as candProfGet, PUT as candProfPut } from "@/app/api/candidate-profile/route";
import { POST as cvPost } from "@/app/api/cv-profiles/route";
import { GET as hrAnalyticsGet } from "@/app/api/hr/analytics/route";
import { GET as interviewIcsGet } from "@/app/api/interviews/[id]/ics/route";
import { PATCH as interviewPatch } from "@/app/api/interviews/[id]/route";
import { GET as interviewsGet, POST as interviewsPost } from "@/app/api/interviews/route";
import { POST as jobRescoreAllPost } from "@/app/api/jobs/[id]/rescore-all/route";
import { PUT as jobPut } from "@/app/api/jobs/[id]/route";
import { POST as jobViewPost } from "@/app/api/jobs/[id]/view/route";
import { GET as jobsGet, POST as jobsPost } from "@/app/api/jobs/route";
import { GET as notifGet, PATCH as notifPatch } from "@/app/api/notifications/route";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test("E2E Journey: Complete multi-actor recruitment lifecycle from Job Posting to Accepted Offer & Analytics", async () => {
  const actors = await resetAndSeedTestDb();

  // 1. HR A posts an active Python Backend job
  const postJob = await withSession(actors.hrAToken, () =>
    jobsPost(
      jsonReq("http://localhost/api/jobs", "POST", {
        title: "Kỹ sư Backend Python & FastAPI",
        job_category: "Công nghệ thông tin",
        location: "TP. Hồ Chí Minh",
        description: "Xây dựng dịch vụ phân tích CV, REST API hiệu năng cao với Python, FastAPI và MongoDB.",
        requirements: "Tối thiểu 2 năm kinh nghiệm Python, FastAPI, Docker, Git.",
        benefits: "Lương tháng 13, bảo hiểm sức khỏe toàn diện.",
        required_skills: ["Python", "FastAPI", "Docker"],
        salary_min: 22,
        salary_max: 35,
        vacancies: 2,
        deadline: "2099-12-31",
        status: "active",
      })
    )
  );
  assert.equal(postJob.result.status, 200);
  const createdJob = ((await postJob.result.json()) as { job: { id: number; slug: string } }).job;

  // 2. Public job search & view counter increment
  const searchJobs = await withSession(null, () =>
    jobsGet(new Request("http://localhost/api/jobs?q=fastapi+tphcm&sort=luong"))
  );
  assert.equal(searchJobs.result.status, 200);
  const searchData = (await searchJobs.result.json()) as { total: number };
  assert.equal(searchData.total, 1);

  const viewRes = await withSession(null, () =>
    jobViewPost(new Request(`http://localhost/api/jobs/${createdJob.id}/view`, { method: "POST" }), {
      params: Promise.resolve({ id: String(createdJob.id) }),
    })
  );
  assert.equal(viewRes.result.status, 200);

  // 3. Candidate 1 updates online profile & uploads real Python Backend PDF CV
  const profPut = await withSession(actors.cand1Token, () =>
    candProfPut(
      jsonReq("http://localhost/api/candidate-profile", "PUT", {
        headline: "Python Backend Engineer",
        city: "TP. Hồ Chí Minh",
        skills: [{ name: "Python" }, { name: "FastAPI" }, { name: "Docker" }],
        experiences: [{ company: "Vincode", position: "Backend Dev", start: "2022-01", end: "2024-12" }],
      })
    )
  );
  assert.equal(profPut.result.status, 200);
  assert.equal((await withSession(actors.cand1Token, () => candProfGet())).result.status, 200);

  const pdfBytes = fs.readFileSync(path.join(process.cwd(), "storage", "cvs", "Nguyen_Minh_Anh_Python_Backend_CV.pdf"));
  const upCv = await withSession(actors.cand1Token, () =>
    cvPost(
      jsonReq("http://localhost/api/cv-profiles", "POST", {
        file_name: "Nguyen_Minh_Anh_Python_Backend_CV.pdf",
        cv_title: "CV Backend Python Chính",
        file_base64: pdfBytes.toString("base64"),
      })
    )
  );
  assert.equal(upCv.result.status, 200);
  const cvId = ((await upCv.result.json()) as { cv_profile: { id: number } }).cv_profile.id;

  // 4. Candidate 1 submits application -> scored by BGE-M3; duplicate apply returns 409
  const applyRes = await withSession(actors.cand1Token, () =>
    appsPost(
      jsonReq("http://localhost/api/applications", "POST", {
        job_id: createdJob.id,
        cv_profile_id: cvId,
        cover_letter: "Em rất mong được đóng góp cho đội ngũ kỹ thuật của công ty.",
      })
    )
  );
  assert.equal(applyRes.result.status, 200);
  const appId = ((await applyRes.result.json()) as { application: { id: number } }).application.id;

  const dupApply = await withSession(actors.cand1Token, () =>
    appsPost(jsonReq("http://localhost/api/applications", "POST", { job_id: createdJob.id, cv_profile_id: cvId }))
  );
  assert.equal(dupApply.result.status, 409);

  // 5. QT-05 / CC-08: Candidate GET /api/applications leaks ZERO HR-internal fields
  const candAppsRes = await withSession(actors.cand1Token, () =>
    appsGet(new Request("http://localhost/api/applications"))
  );
  assert.equal(candAppsRes.result.status, 200);
  const candAppsJson = (await candAppsRes.result.json()) as { applications: Record<string, unknown>[] };
  assert.equal(candAppsJson.applications.length, 1);
  const candView = candAppsJson.applications[0];
  assert.equal(candView.ai_evaluation ?? null, null);
  assert.equal(candView.rating ?? null, null);
  assert.deepEqual(candView.tags ?? [], []);
  assert.equal(candView.rejection_reason ?? null, null);
  assert.equal(candView.hr_notes ?? null, null);

  // 6. Regression DEF-02: HR filtering "pending" list does NOT mutate status or viewed_by_hr_at
  const hrPendingList = await withSession(actors.hrAToken, () =>
    appsGet(new Request(`http://localhost/api/applications?jobId=${createdJob.id}&status=pending&compact=1`))
  );
  const hrListData = (await hrPendingList.result.json()) as {
    applications: Array<{ id: number; status: string; viewed_by_hr_at: string | null }>;
  };
  assert.equal(hrListData.applications.length, 1);
  assert.equal(hrListData.applications[0].status, "pending");
  assert.equal(hrListData.applications[0].viewed_by_hr_at, null);

  // 7. Tuần 13 flow: HR edits JD skills -> jd_changed=true & stale_count=1 -> rescore-all updates score & history
  const editJob = await withSession(actors.hrAToken, () =>
    jobPut(
      jsonReq(`http://localhost/api/jobs/${createdJob.id}`, "PUT", {
        required_skills: ["Python", "FastAPI", "Docker", "PostgreSQL"],
      }),
      { params: Promise.resolve({ id: String(createdJob.id) }) }
    )
  );
  assert.equal(editJob.result.status, 200);
  const editBody = (await editJob.result.json()) as { jd_changed: boolean; job: { stale_count: number } };
  assert.equal(editJob.result.status, 200);
  assert.equal(editBody.jd_changed, true);
  assert.equal(editBody.job.stale_count, 1);

  const rescoreAll = await withSession(actors.hrAToken, () =>
    jobRescoreAllPost(
      jsonReq(`http://localhost/api/jobs/${createdJob.id}/rescore-all`, "POST", { onlyStale: true }),
      { params: Promise.resolve({ id: String(createdJob.id) }) }
    )
  );
  assert.equal(rescoreAll.result.status, 200);
  assert.equal(((await rescoreAll.result.json()) as { rescored: number }).rescored, 1);

  // Single application rescore endpoint
  const singleRescore = await withSession(actors.hrAToken, () =>
    appRescorePost(new Request(`http://localhost/api/applications/${appId}`, { method: "POST" }), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  assert.equal(singleRescore.result.status, 200);

  // 8. HR opens application detail (sets viewed_by_hr_at), adds rating, tags, and internal note
  const detailOpen = await withSession(actors.hrAToken, () =>
    appDetailGet(new Request(`http://localhost/api/applications/${appId}`), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  assert.equal(detailOpen.result.status, 200);
  const openedApp = ((await detailOpen.result.json()) as { application: { viewed_by_hr_at: string | null } }).application;
  assert.ok(openedApp.viewed_by_hr_at);

  await withSession(actors.hrAToken, () =>
    appDetailPatch(
      jsonReq(`http://localhost/api/applications/${appId}`, "PATCH", {
        status: "reviewing",
        rating: 5,
        tags: ["Top Python", "HCMUTE"],
      }),
      { params: Promise.resolve({ id: String(appId) }) }
    )
  );

  const addNote = await withSession(actors.hrAToken, () =>
    notePost(jsonReq(`http://localhost/api/applications/${appId}/notes`, "POST", { content: "Ứng viên nắm vững kiến trúc microservices." }), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  assert.equal(addNote.result.status, 200);
  const noteId = ((await addNote.result.json()) as { note: { id: number } }).note.id;
  assert.equal(
    (await withSession(actors.hrAToken, () => notesGet(new Request(`http://localhost/api/applications/${appId}/notes`), { params: Promise.resolve({ id: String(appId) }) }))).result.status,
    200
  );
  assert.equal(
    (await withSession(actors.hrAToken, () => noteDelete(new Request(`http://localhost/api/applications/${appId}/notes?noteId=${noteId}`, { method: "DELETE" }), { params: Promise.resolve({ id: String(appId) }) }))).result.status,
    200
  );

  // 9. HR schedules interview -> auto-transitions to interviewing; overlapping time returns 409 conflict
  const slotIso = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const ivCreate = await withSession(actors.hrAToken, () =>
    interviewsPost(
      jsonReq("http://localhost/api/interviews", "POST", {
        application_id: appId,
        scheduled_at: slotIso,
        duration_min: 60,
        mode: "online",
        location: "https://meet.google.com/dungviec-demo",
        interviewer: "ThS. Đoàn Văn Thanh Phong",
      })
    )
  );
  assert.equal(ivCreate.result.status, 200);
  const ivId = ((await ivCreate.result.json()) as { interview: { id: number } }).interview.id;

  const conflictIv = await withSession(actors.hrAToken, () =>
    interviewsPost(
      jsonReq("http://localhost/api/interviews", "POST", {
        application_id: appId,
        scheduled_at: slotIso,
        duration_min: 45,
        mode: "online",
        location: "https://meet.google.com/conflict",
      })
    )
  );
  assert.equal(conflictIv.result.status, 409);

  // 10. Candidate confirms interview, downloads .ics; HR submits feedback -> offered -> accepted
  const candConfirm = await withSession(actors.cand1Token, () =>
    interviewPatch(
      jsonReq(`http://localhost/api/interviews/${ivId}`, "PATCH", {
        response: "accepted",
        note: "Em xác nhận tham dự đúng giờ.",
      }),
      { params: Promise.resolve({ id: String(ivId) }) }
    )
  );
  assert.equal(candConfirm.result.status, 200);

  const icsRes = await withSession(actors.cand1Token, () =>
    interviewIcsGet(new Request(`http://localhost/api/interviews/${ivId}/ics`), {
      params: Promise.resolve({ id: String(ivId) }),
    })
  );
  assert.equal(icsRes.result.status, 200);
  assert.match(await icsRes.result.text(), /BEGIN:VCALENDAR/);

  const hrFeedback = await withSession(actors.hrAToken, () =>
    interviewPatch(
      jsonReq(`http://localhost/api/interviews/${ivId}`, "PATCH", {
        feedback: { technical: 5, communication: 5, culture_fit: 4, overall: 5, result: "pass", comment: "Rất tốt" },
      }),
      { params: Promise.resolve({ id: String(ivId) }) }
    )
  );
  assert.equal(hrFeedback.result.status, 200);
  assert.equal((await withSession(actors.cand1Token, () => interviewsGet(new Request("http://localhost/api/interviews")))).result.status, 200);
  assert.equal((await withSession(actors.hrAToken, () => interviewsGet(new Request("http://localhost/api/interviews")))).result.status, 200);

  await withSession(actors.hrAToken, () =>
    appDetailPatch(jsonReq(`http://localhost/api/applications/${appId}`, "PATCH", { status: "offered" }), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  const hireRes = await withSession(actors.hrAToken, () =>
    appDetailPatch(jsonReq(`http://localhost/api/applications/${appId}`, "PATCH", { status: "accepted" }), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  assert.equal(hireRes.result.status, 200);

  // Candidate cannot withdraw an accepted application -> 400 (QT-08 / AC-06.5)
  const lateWithdraw = await withSession(actors.cand1Token, () =>
    appDetailPatch(jsonReq(`http://localhost/api/applications/${appId}`, "PATCH", { action: "withdraw" }), {
      params: Promise.resolve({ id: String(appId) }),
    })
  );
  assert.equal(lateWithdraw.result.status, 400);

  // 11. HR exports CSV (UTF-8 BOM), reads HR analytics funnel, and reads/marks notifications
  const csvExport = await withSession(actors.hrAToken, () =>
    appsExportGet(new Request(`http://localhost/api/applications/export?jobId=${createdJob.id}`))
  );
  assert.equal(csvExport.result.status, 200);
  const csvText = await csvExport.result.text();
  assert.ok(csvText.includes("Nguyễn Minh Anh"));

  const analyticsRes = await withSession(actors.hrAToken, () =>
    hrAnalyticsGet(new Request("http://localhost/api/hr/analytics?days=30"))
  );
  assert.equal(analyticsRes.result.status, 200);

  const notifsRes = await withSession(actors.cand1Token, () =>
    notifGet(new Request("http://localhost/api/notifications?limit=20"))
  );
  assert.equal(notifsRes.result.status, 200);
  const markRead = await withSession(actors.cand1Token, () =>
    notifPatch(jsonReq("http://localhost/api/notifications", "PATCH", { all: true }))
  );
  assert.equal(markRead.result.status, 200);

  // Also test candidate withdrawal & re-apply cycle on a second application (AC-06.5)
  const secondJob = await withSession(actors.hrAToken, () =>
    jobsPost(
      jsonReq("http://localhost/api/jobs", "POST", {
        title: "Kỹ sư Dữ liệu Python",
        location: "TP. Hồ Chí Minh",
        description: "Xây dựng đường ống dữ liệu và chỉ mục tìm kiếm cho hệ thống tuyển dụng.",
        required_skills: ["Python", "SQL"],
        deadline: "2099-12-31",
        status: "active",
      })
    )
  );
  const job2Id = ((await secondJob.result.json()) as { job: { id: number } }).job.id;
  const appWithdrawRes = await withSession(actors.cand1Token, () =>
    appsPost(jsonReq("http://localhost/api/applications", "POST", { job_id: job2Id, cv_profile_id: cvId }))
  );
  const appWId = ((await appWithdrawRes.result.json()) as { application: { id: number } }).application.id;
  const withdrawOk = await withSession(actors.cand1Token, () =>
    appDetailPatch(jsonReq(`http://localhost/api/applications/${appWId}`, "PATCH", { action: "withdraw", note: "Xin rút để bổ sung dự án" }), {
      params: Promise.resolve({ id: String(appWId) }),
    })
  );
  assert.equal(withdrawOk.result.status, 200);
  const reapplyOk = await withSession(actors.cand1Token, () =>
    appsPost(jsonReq("http://localhost/api/applications", "POST", { job_id: job2Id, cv_profile_id: cvId }))
  );
  assert.equal(reapplyOk.result.status, 200);
});
