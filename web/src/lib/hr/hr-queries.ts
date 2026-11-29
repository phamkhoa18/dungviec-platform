/**
 * Truy vấn MongoDB tối ưu cho các API đọc nóng phía HR & xem CV:
 * - Chỉ nạp đúng collection và trường cần thiết (`projection`), tránh tải toàn bộ 11 collection.
 * - Dùng `Map` index để join O(1) thay vì O(N²).
 * - Đánh dấu `viewed_by_hr_at` bằng atomic `updateOne` thay cho `writeDb()`.
 */
import { ObjectId, type Db, type Document } from "mongodb";
import {
  fromMongoDoc,
  getMongoDb,
  SYSTEM_COLLECTION,
  toMongoDoc,
} from "@/lib/db/mongo-client";
import {
  enforceJobDeadlinesMongo,
  ensureDbReady,
  generateObjectId,
  sanitizeUser,
} from "@/lib/db/store";
import type {
  AiEvaluationRecord,
  ApplicationNoteRecord,
  ApplicationRecord,
  CandidateProfileRecord,
  CompanyRecord,
  CvProfileRecord,
  InterviewRecord,
  JobRecord,
  NotificationRecord,
  UserRecord,
} from "@/lib/db/types";
import {
  jobStatsFromCollections,
  ownsJob,
  publicCompany,
} from "@/lib/hr/hr-server";
import {
  normalizeStatus,
  STATUS_META,
  vnToday,
} from "@/lib/recruitment/status";
import { matchesSearchQuery } from "@/lib/utils";

type SystemDoc = { _id: string; values?: Record<string, unknown> };

function dayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}

function buildAppLookupFilter(idOrHex: string): Document | null {
  const trimmed = idOrHex.trim();
  const numId = Number(trimmed);
  const clauses: Document[] = [];
  if (Number.isFinite(numId) && numId > 0 && String(numId) === trimmed) {
    clauses.push({ id: numId });
  }
  if (/^[0-9a-f]{24}$/i.test(trimmed)) {
    clauses.push({ _id: new ObjectId(trimmed.toLowerCase()) });
  }
  if (clauses.length === 0) return null;
  return clauses.length === 1 ? clauses[0] : { $or: clauses };
}

export async function allocateMongoCounter(
  mdb: Db,
  key: "notifications" | "application_notes"
): Promise<number> {
  const sysColl = mdb.collection<SystemDoc>(SYSTEM_COLLECTION);
  const res = await sysColl.findOneAndUpdate(
    { _id: "counters" },
    { $inc: { [`values.${key}`]: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  const values = (res?.values || {}) as Record<string, unknown>;
  let nextVal = Number(values[key] || 0);

  const latest = await mdb
    .collection(key)
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();
  const maxExisting = Number(latest?.id || 0);
  if (nextVal <= maxExisting) {
    nextVal = maxExisting + 1;
    await sysColl.updateOne(
      { _id: "counters" },
      { $max: { [`values.${key}`]: nextVal } },
      { upsert: true }
    );
  }
  return nextVal;
}

async function getHrCompanyAndJobs(
  mdb: Db,
  userId: number,
  compactJobs: boolean
): Promise<{ company: CompanyRecord | null; jobs: JobRecord[] }> {
  const compRaw = await mdb
    .collection("companies")
    .findOne({ hr_user_id: userId });
  const company = compRaw ? fromMongoDoc<CompanyRecord>(compRaw) : null;

  const jobFilter: Document = company
    ? { $or: [{ hr_user_id: userId }, { company_id: company.id }] }
    : { hr_user_id: userId };

  const projection: Document | undefined = compactJobs
    ? { description: 0, requirements: 0, benefits: 0 }
    : undefined;

  const jobsRaw = await mdb
    .collection("jobs")
    .find(jobFilter, projection ? { projection } : undefined)
    .sort({ id: 1 })
    .toArray();

  return {
    company,
    jobs: jobsRaw.map((j) => fromMongoDoc<JobRecord>(j)),
  };
}

export interface ListApplicationsParams {
  userId: number;
  role: "hr" | "candidate";
  jobId?: string | null;
  status?: string | null;
  fit?: string | null;
  q?: string | null;
  minScore?: number;
  sortBy?: string | null;
  page?: number;
  limit?: number;
  compact?: boolean;
}

export async function listApplicationsFast(params: ListApplicationsParams) {
  await ensureDbReady();
  await enforceJobDeadlinesMongo();
  const mdb = await getMongoDb();

  const {
    userId,
    role,
    jobId: jobIdParam,
    status: statusParam,
    fit: fitParam,
    q,
    minScore = 0,
    sortBy = "score_desc",
    page = 1,
    limit = 0,
    compact = false,
  } = params;

  const companyMap = new Map<number, CompanyRecord>();
  const jobMap = new Map<number, JobRecord>();

  let appFilter: Document;
  if (role === "candidate") {
    appFilter = { candidate_id: userId };
    if (jobIdParam && jobIdParam !== "all") {
      const n = Number(jobIdParam);
      if (Number.isFinite(n)) appFilter.job_id = n;
    }
  } else {
    const { company, jobs } = await getHrCompanyAndJobs(mdb, userId, compact);
    if (company) companyMap.set(company.id, company);
    for (const j of jobs) jobMap.set(j.id, j);

    let scopedJobIds = jobs.map((j) => j.id);
    if (jobIdParam && jobIdParam !== "all") {
      const matched = jobs.filter(
        (j) => String(j.id) === jobIdParam || j._id === jobIdParam
      );
      scopedJobIds = matched.map((j) => j.id);
    }
    if (scopedJobIds.length === 0) {
      return {
        applications: [],
        total: 0,
        page,
        limit: limit || 0,
        totalPages: 1,
      };
    }
    appFilter = { job_id: { $in: scopedJobIds } };
  }

  const appProjection: Document = compact
    ? { cv_snapshot: 0 }
    : { "cv_snapshot.raw_text": 0, "cv_snapshot.parsed_data": 0 };

  const appsRaw = await mdb
    .collection("applications")
    .find(appFilter, { projection: appProjection })
    .toArray();

  let apps = appsRaw.map((a) => fromMongoDoc<ApplicationRecord>(a));
  if (statusParam && statusParam !== "all") {
    apps = apps.filter((a) => normalizeStatus(a.status) === statusParam);
  }

  if (apps.length === 0) {
    return {
      applications: [],
      total: 0,
      page,
      limit: limit || 0,
      totalPages: 1,
    };
  }

  // Nếu là ứng viên, nạp danh sách job & company tương ứng
  if (role === "candidate") {
    const jobIds = Array.from(new Set(apps.map((a) => a.job_id)));
    const jobsRaw = await mdb
      .collection("jobs")
      .find(
        { id: { $in: jobIds } },
        compact ? { projection: { description: 0, requirements: 0, benefits: 0 } } : undefined
      )
      .toArray();
    const companyIds = new Set<number>();
    for (const raw of jobsRaw) {
      const job = fromMongoDoc<JobRecord>(raw);
      jobMap.set(job.id, job);
      companyIds.add(job.company_id);
    }
    if (companyIds.size > 0) {
      const compsRaw = await mdb
        .collection("companies")
        .find({ id: { $in: Array.from(companyIds) } })
        .toArray();
      for (const raw of compsRaw) {
        const comp = fromMongoDoc<CompanyRecord>(raw);
        companyMap.set(comp.id, comp);
      }
    }
  } else {
    // Bảo đảm mọi job còn thiếu company (trường hợp công ty khác ID hiếm gặp) đều có thông tin công ty
    const missingCompIds = Array.from(
      new Set(
        Array.from(jobMap.values())
          .map((j) => j.company_id)
          .filter((cid) => !companyMap.has(cid))
      )
    );
    if (missingCompIds.length > 0) {
      const compsRaw = await mdb
        .collection("companies")
        .find({ id: { $in: missingCompIds } })
        .toArray();
      for (const raw of compsRaw) {
        const comp = fromMongoDoc<CompanyRecord>(raw);
        companyMap.set(comp.id, comp);
      }
    }
  }

  const candidateIds = Array.from(new Set(apps.map((a) => a.candidate_id)));
  const cvIds = Array.from(
    new Set(apps.map((a) => a.cv_profile_id).filter((id) => typeof id === "number"))
  );
  const appIds = apps.map((a) => a.id);

  const [usersRaw, cvsRaw, evalsRaw, interviewsRaw, notesRaw] = await Promise.all([
    mdb
      .collection("users")
      .find({ id: { $in: candidateIds } }, { projection: { password_hash: 0 } })
      .toArray(),
    cvIds.length
      ? mdb
          .collection("cv_profiles")
          .find(
            { id: { $in: cvIds } },
            { projection: { raw_text: 0, parsed_data: 0 } }
          )
          .toArray()
      : Promise.resolve([]),
    role === "hr"
      ? mdb
          .collection("ai_evaluations")
          .find({ application_id: { $in: appIds } })
          .toArray()
      : Promise.resolve([]),
    mdb
      .collection("interviews")
      .find({ application_id: { $in: appIds } })
      .sort({ scheduled_at: 1 })
      .toArray(),
    role === "hr"
      ? mdb
          .collection("application_notes")
          .find(
            { application_id: { $in: appIds } },
            { projection: { id: 1, application_id: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  const userById = new Map<number, UserRecord>();
  for (const r of usersRaw) {
    const u = fromMongoDoc<UserRecord>(r);
    userById.set(u.id, u);
  }

  const cvById = new Map<number, CvProfileRecord>();
  for (const r of cvsRaw) {
    const cv = fromMongoDoc<CvProfileRecord>(r);
    cvById.set(cv.id, cv);
  }

  const evalByAppId = new Map<number, AiEvaluationRecord>();
  for (const r of evalsRaw) {
    const ev = fromMongoDoc<AiEvaluationRecord>(r);
    evalByAppId.set(ev.application_id, ev);
  }

  const interviewsByAppId = new Map<number, InterviewRecord[]>();
  for (const r of interviewsRaw) {
    const iv = fromMongoDoc<InterviewRecord>(r);
    const arr = interviewsByAppId.get(iv.application_id) || [];
    arr.push(iv);
    interviewsByAppId.set(iv.application_id, arr);
  }

  const notesCountByAppId = new Map<number, number>();
  for (const r of notesRaw) {
    const aid = Number(r.application_id);
    notesCountByAppId.set(aid, (notesCountByAppId.get(aid) || 0) + 1);
  }

  let enriched = apps.map((app) => {
    const job = jobMap.get(app.job_id) || null;
    const company = job ? companyMap.get(job.company_id) || null : null;
    const candidate = userById.get(app.candidate_id) || null;
    const cvProfile = cvById.get(app.cv_profile_id) || null;
    const aiEvaluation =
      role === "hr" ? evalByAppId.get(app.id) || null : null;
    const interviews = interviewsByAppId.get(app.id) || [];

    const compactJob =
      compact && job
        ? ({
            _id: job._id,
            id: job.id,
            company_id: job.company_id,
            hr_user_id: job.hr_user_id,
            title: job.title,
            slug: job.slug,
            status: job.status,
            location: job.location,
            salary_range: job.salary_range,
            jd_hash: job.jd_hash,
          } as unknown as JobRecord)
        : job;

    const compactCompany = company
      ? compact
        ? {
            id: company.id,
            name: company.name,
            company_name: company.company_name,
            slug: company.slug,
            logo_url: company.logo_url,
            verified: company.verified,
          }
        : publicCompany(company)
      : null;

    if (role === "candidate") {
      return {
        ...app,
        cv_snapshot: compact ? null : app.cv_snapshot ?? null,
        status: normalizeStatus(app.status),
        job: compactJob,
        company: compactCompany,
        candidate: candidate ? sanitizeUser(candidate) : null,
        cv_profile: cvProfile,
        candidate_profile: null,
        ai_evaluation: null,
        ai_is_stale: false,
        hr_notes: null,
        rating: null,
        tags: [],
        rejection_reason: null,
        notes_count: 0,
        interviews: interviews.map((iv) => ({ ...iv, feedback: null })),
        status_history: (app.status_history || []).map((h) => ({
          ...h,
          note: null,
        })),
        is_new: !app.viewed_by_hr_at,
      };
    }

    return {
      ...app,
      cv_snapshot: compact ? null : app.cv_snapshot ?? null,
      status: normalizeStatus(app.status),
      job: compactJob,
      company: compactCompany,
      candidate: candidate ? sanitizeUser(candidate) : null,
      cv_profile: cvProfile,
      candidate_profile: null,
      ai_evaluation: aiEvaluation,
      ai_is_stale: !!(
        aiEvaluation?.jd_hash &&
        job?.jd_hash &&
        aiEvaluation.jd_hash !== job.jd_hash
      ),
      interviews,
      notes_count: notesCountByAppId.get(app.id) || 0,
      is_new: !app.viewed_by_hr_at,
    };
  });

  if (fitParam && fitParam !== "all" && role === "hr") {
    if (fitParam === "pending_evaluation") {
      enriched = enriched.filter(
        (item) =>
          !item.ai_evaluation ||
          item.ai_evaluation.evaluation_status === "pending_evaluation"
      );
    } else {
      enriched = enriched.filter(
        (item) =>
          item.ai_evaluation?.evaluation_status !== "pending_evaluation" &&
          item.ai_evaluation?.predicted_label === fitParam
      );
    }
  }

  if (minScore > 0 && role === "hr") {
    enriched = enriched.filter(
      (item) => (item.ai_evaluation?.match_score ?? 0) >= minScore
    );
  }

  const cleanQ = (q || "").trim();
  if (cleanQ && role === "hr") {
    enriched = enriched.filter((item) =>
      matchesSearchQuery(
        cleanQ,
        item.candidate?.full_name,
        item.candidate?.email,
        item.job?.title,
        ...(item.cv_profile?.extracted_skills ?? []),
        ...(item.ai_evaluation?.matched_skills ?? []),
        ...(item.tags ?? [])
      )
    );
  }

  // Sắp xếp toàn cục trước khi cắt trang
  enriched.sort((a, b) => {
    if (role === "candidate" || sortBy === "newest") {
      return b.applied_at.localeCompare(a.applied_at);
    }
    if (sortBy === "rating_desc") {
      return (
        (b.rating ?? 0) - (a.rating ?? 0) ||
        (b.ai_evaluation?.match_score ?? 0) -
          (a.ai_evaluation?.match_score ?? 0) ||
        b.id - a.id
      );
    }
    const scoreA = a.ai_evaluation?.match_score ?? -1;
    const scoreB = b.ai_evaluation?.match_score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.id - a.id;
  });

  const total = enriched.length;
  const effectiveLimit = limit > 0 ? limit : total || 1;
  const totalPages = Math.max(1, Math.ceil(total / effectiveLimit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const paged =
    limit > 0
      ? enriched.slice((safePage - 1) * limit, safePage * limit)
      : enriched;

  return {
    applications: paged,
    total,
    page: safePage,
    limit: limit || total,
    totalPages,
  };
}

export async function getApplicationDetailFast(params: {
  idOrHex: string;
  userId: number;
  role: string;
}) {
  await ensureDbReady();
  const mdb = await getMongoDb();

  const filter = buildAppLookupFilter(params.idOrHex);
  if (!filter) {
    return { status: 404 as const, error: "Không tìm thấy đơn ứng tuyển." };
  }

  const appRaw = await mdb.collection("applications").findOne(filter);
  if (!appRaw) {
    return { status: 404 as const, error: "Không tìm thấy đơn ứng tuyển." };
  }
  const app = fromMongoDoc<ApplicationRecord>(appRaw);

  if (params.role === "candidate") {
    if (app.candidate_id !== params.userId) {
      return { status: 404 as const, error: "Không tìm thấy đơn ứng tuyển." };
    }
    const jobRaw = await mdb.collection("jobs").findOne({ id: app.job_id });
    const job = jobRaw ? fromMongoDoc<JobRecord>(jobRaw) : null;
    const [compRaw, ivsRaw] = await Promise.all([
      job
        ? mdb.collection("companies").findOne({ id: job.company_id })
        : Promise.resolve(null),
      mdb
        .collection("interviews")
        .find({ application_id: app.id })
        .sort({ scheduled_at: 1 })
        .toArray(),
    ]);
    const comp = compRaw ? fromMongoDoc<CompanyRecord>(compRaw) : null;
    const interviews = ivsRaw.map((r) => fromMongoDoc<InterviewRecord>(r));

    return {
      status: 200 as const,
      application: {
        ...app,
        status: normalizeStatus(app.status),
        hr_notes: null,
        rating: null,
        tags: [],
        rejection_reason: null,
        status_history: (app.status_history || []).map((h) => ({
          ...h,
          note: null,
        })),
        job,
        company: publicCompany(comp),
        interviews: interviews.map((iv) => ({ ...iv, feedback: null })),
      },
    };
  }

  if (params.role !== "hr") {
    return { status: 403 as const, error: "Không có quyền truy cập." };
  }

  const [companyRaw, jobRaw] = await Promise.all([
    mdb.collection("companies").findOne({ hr_user_id: params.userId }),
    mdb.collection("jobs").findOne({ id: app.job_id }),
  ]);
  const company = companyRaw ? fromMongoDoc<CompanyRecord>(companyRaw) : null;
  const job = jobRaw ? fromMongoDoc<JobRecord>(jobRaw) : null;

  if (!job || !ownsJob(job, params.userId, company)) {
    return {
      status: 403 as const,
      error: "Bạn chỉ có quyền xử lý hồ sơ thuộc công ty của mình.",
    };
  }

  // Ghi nhận "đã xem" bằng atomic updateOne thay cho full writeDb
  if (!app.viewed_by_hr_at) {
    const nowIso = new Date().toISOString();
    const upd = await mdb
      .collection("applications")
      .updateOne(
        { id: app.id, viewed_by_hr_at: null },
        { $set: { viewed_by_hr_at: nowIso } }
      );
    app.viewed_by_hr_at = nowIso;
    if (upd.modifiedCount > 0) {
      const notifId = await allocateMongoCounter(mdb, "notifications");
      const notif: NotificationRecord = {
        _id: generateObjectId(),
        id: notifId,
        user_id: app.candidate_id,
        type: "application_viewed",
        title: `Nhà tuyển dụng đã xem hồ sơ "${job.title}"`,
        body: "Hồ sơ của bạn đã được nhà tuyển dụng mở xem.",
        link: "/ung-vien/tai-khoan?tab=applications",
        read: false,
        created_at: nowIso,
      };
      await mdb.collection("notifications").insertOne(toMongoDoc(notif));
    }
  }

  const [candRaw, evRaw, cvRaw, profRaw, ivsRaw, notesRaw] = await Promise.all([
    mdb
      .collection("users")
      .findOne({ id: app.candidate_id }, { projection: { password_hash: 0 } }),
    mdb.collection("ai_evaluations").findOne({ application_id: app.id }),
    mdb.collection("cv_profiles").findOne({ id: app.cv_profile_id }),
    mdb.collection("candidate_profiles").findOne({ user_id: app.candidate_id }),
    mdb
      .collection("interviews")
      .find({ application_id: app.id })
      .sort({ scheduled_at: 1 })
      .toArray(),
    mdb
      .collection("application_notes")
      .find({ application_id: app.id })
      .sort({ created_at: -1 })
      .toArray(),
  ]);

  const candidate = candRaw ? fromMongoDoc<UserRecord>(candRaw) : null;
  const ev = evRaw ? fromMongoDoc<AiEvaluationRecord>(evRaw) : null;
  const cvProfile = cvRaw ? fromMongoDoc<CvProfileRecord>(cvRaw) : null;
  const candidateProfile = profRaw
    ? fromMongoDoc<CandidateProfileRecord>(profRaw)
    : null;
  const interviews = ivsRaw.map((r) => fromMongoDoc<InterviewRecord>(r));
  const notes = notesRaw.map((r) => fromMongoDoc<ApplicationNoteRecord>(r));

  return {
    status: 200 as const,
    application: {
      ...app,
      status: normalizeStatus(app.status),
      job,
      company: publicCompany(company),
      candidate: candidate ? sanitizeUser(candidate) : null,
      cv_profile: cvProfile,
      candidate_profile: candidateProfile,
      ai_evaluation: ev,
      ai_is_stale: !!(
        ev?.jd_hash &&
        job.jd_hash &&
        ev.jd_hash !== job.jd_hash
      ),
      interviews,
      notes,
      notes_count: notes.length,
      is_new: false,
    },
  };
}

export async function getApplicationNotesFast(params: {
  idOrHex: string;
  userId: number;
}) {
  await ensureDbReady();
  const mdb = await getMongoDb();
  const filter = buildAppLookupFilter(params.idOrHex);
  if (!filter) {
    return { status: 404 as const, error: "Không tìm thấy đơn ứng tuyển." };
  }
  const appRaw = await mdb
    .collection("applications")
    .findOne(filter, { projection: { id: 1, job_id: 1 } });
  if (!appRaw) {
    return { status: 404 as const, error: "Không tìm thấy đơn ứng tuyển." };
  }
  const appId = Number(appRaw.id);
  const jobId = Number(appRaw.job_id);

  const [companyRaw, jobRaw] = await Promise.all([
    mdb.collection("companies").findOne({ hr_user_id: params.userId }),
    mdb.collection("jobs").findOne({ id: jobId }),
  ]);
  const company = companyRaw ? fromMongoDoc<CompanyRecord>(companyRaw) : null;
  const job = jobRaw ? fromMongoDoc<JobRecord>(jobRaw) : null;
  if (!job || !ownsJob(job, params.userId, company)) {
    return {
      status: 403 as const,
      error: "Bạn chỉ có quyền xử lý hồ sơ thuộc công ty của mình.",
    };
  }

  const notesRaw = await mdb
    .collection("application_notes")
    .find({ application_id: appId })
    .sort({ created_at: -1 })
    .toArray();
  return {
    status: 200 as const,
    notes: notesRaw.map((n) => fromMongoDoc<ApplicationNoteRecord>(n)),
  };
}

export async function getCvForDownloadFast(params: {
  cvIdRaw: string;
  userId: number;
  role: string;
}) {
  await ensureDbReady();
  const mdb = await getMongoDb();
  const cvId = Number(params.cvIdRaw);
  if (!Number.isFinite(cvId)) {
    return { status: 404 as const, error: "Không tìm thấy CV." };
  }

  const cvRaw = await mdb
    .collection("cv_profiles")
    .findOne({ id: cvId }, { projection: { raw_text: 0, parsed_data: 0 } });
  if (!cvRaw) {
    return { status: 404 as const, error: "Không tìm thấy CV." };
  }
  const cv = fromMongoDoc<CvProfileRecord>(cvRaw);

  let allowed = cv.user_id === params.userId;
  if (!allowed && params.role === "hr") {
    const { jobs } = await getHrCompanyAndJobs(mdb, params.userId, true);
    const jobIds = jobs.map((j) => j.id);
    if (jobIds.length > 0) {
      const hit = await mdb.collection("applications").findOne(
        { cv_profile_id: cv.id, job_id: { $in: jobIds } },
        { projection: { id: 1 } }
      );
      allowed = !!hit;
    }
  }

  if (!allowed) {
    return { status: 403 as const, error: "Bạn không có quyền xem CV này." };
  }
  return { status: 200 as const, cv };
}

export async function getHrAnalyticsFast(params: {
  userId: number;
  days: number;
}) {
  await ensureDbReady();
  await enforceJobDeadlinesMongo();
  const mdb = await getMongoDb();

  const { jobs } = await getHrCompanyAndJobs(mdb, params.userId, true);
  const jobIds = jobs.map((j) => j.id);
  const jobById = new Map(jobs.map((j) => [j.id, j]));

  const appsRaw = jobIds.length
    ? await mdb
        .collection("applications")
        .find(
          { job_id: { $in: jobIds } },
          { projection: { cv_snapshot: 0 } }
        )
        .toArray()
    : [];
  const apps = appsRaw.map((a) => fromMongoDoc<ApplicationRecord>(a));
  const appIds = apps.map((a) => a.id);
  const candidateIds = Array.from(
    new Set(apps.map((a) => a.candidate_id))
  );

  const [evalsRaw, interviewsRaw, usersRaw] = await Promise.all([
    appIds.length
      ? mdb
          .collection("ai_evaluations")
          .find({ application_id: { $in: appIds } })
          .toArray()
      : Promise.resolve([]),
    jobIds.length
      ? mdb
          .collection("interviews")
          .find({ job_id: { $in: jobIds } })
          .toArray()
      : Promise.resolve([]),
    candidateIds.length
      ? mdb
          .collection("users")
          .find(
            { id: { $in: candidateIds } },
            { projection: { id: 1, full_name: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  const allEvals = evalsRaw.map((e) => fromMongoDoc<AiEvaluationRecord>(e));
  const evals = allEvals.filter(
    (e) => e.evaluation_status !== "pending_evaluation"
  );
  const interviews = interviewsRaw.map((iv) =>
    fromMongoDoc<InterviewRecord>(iv)
  );
  const userNameById = new Map<number, string>();
  for (const u of usersRaw) {
    userNameById.set(Number(u.id), String(u.full_name || "Ứng viên"));
  }

  const statusOf = (s: string) => normalizeStatus(s);
  const reached = (a: ApplicationRecord, step: number) =>
    (a.status_history || []).some(
      (h) => STATUS_META[statusOf(h.to)].step >= step
    ) || STATUS_META[statusOf(a.status)].step >= step;

  const now = Date.now();
  const weekAgo = new Date(now - 7 * 86400000).toISOString();
  const views = jobs.reduce((s, j) => s + (j.view_count || 0), 0);

  const hireDurations = apps
    .map((a) => {
      const h = (a.status_history || []).find(
        (x) => statusOf(x.to) === "accepted"
      );
      return h
        ? (new Date(h.at).getTime() - new Date(a.applied_at).getTime()) /
            86400000
        : null;
    })
    .filter((x): x is number => x !== null);

  const dailyCounts = new Map<string, number>();
  for (const a of apps) {
    const dk = dayKey(a.applied_at);
    dailyCounts.set(dk, (dailyCounts.get(dk) || 0) + 1);
  }
  const daily: { date: string; applications: number }[] = [];
  for (let i = params.days - 1; i >= 0; i--) {
    const d = dayKey(new Date(now - i * 86400000).toISOString());
    daily.push({ date: d, applications: dailyCounts.get(d) || 0 });
  }

  const today = vnToday();
  const in7 = dayKey(new Date(now + 7 * 86400000).toISOString());

  const activity = [
    ...apps.map((a) => ({
      type: "application" as const,
      at: a.applied_at,
      text: `${userNameById.get(a.candidate_id) || "Ứng viên"} ứng tuyển "${jobById.get(a.job_id)?.title || ""}"`,
      link: `/nha-tuyen-dung/ung-vien?appId=${a.id}`,
    })),
    ...apps.flatMap((a) =>
      (a.status_history || [])
        .filter((h) => h.from !== null)
        .map((h) => ({
          type: "status" as const,
          at: h.at,
          text: `${userNameById.get(a.candidate_id) || "Ứng viên"}: ${STATUS_META[statusOf(h.to)].hrLabel}`,
          link: `/nha-tuyen-dung/ung-vien?appId=${a.id}`,
        }))
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);

  return {
    kpis: {
      active_jobs: jobs.filter((j) => j.status === "active").length,
      total_jobs: jobs.length,
      total_applications: apps.length,
      new_applications_7d: apps.filter((a) => a.applied_at >= weekAgo).length,
      unviewed: apps.filter((a) => !a.viewed_by_hr_at).length,
      interviewing: apps.filter((a) => statusOf(a.status) === "interviewing")
        .length,
      hired: apps.filter((a) => statusOf(a.status) === "accepted").length,
      avg_ai_score: evals.length
        ? Number(
            (
              evals.reduce((s, e) => s + e.match_score, 0) / evals.length
            ).toFixed(1)
          )
        : null,
      avg_time_to_hire_days: hireDurations.length
        ? Number(
            (
              hireDurations.reduce((s, x) => s + x, 0) / hireDurations.length
            ).toFixed(1)
          )
        : null,
      total_views: views,
    },
    funnel: [
      { key: "views", label: "Lượt xem tin", value: views },
      { key: "applied", label: "Nộp hồ sơ", value: apps.length },
      {
        key: "reviewing",
        label: "Đã xem xét",
        value: apps.filter((a) => reached(a, 1)).length,
      },
      {
        key: "interviewing",
        label: "Phỏng vấn",
        value: apps.filter((a) => reached(a, 2)).length,
      },
      {
        key: "offered",
        label: "Đề nghị",
        value: apps.filter((a) => reached(a, 3)).length,
      },
      {
        key: "accepted",
        label: "Trúng tuyển",
        value: apps.filter((a) => reached(a, 4)).length,
      },
    ],
    status_breakdown: Object.fromEntries(
      (
        [
          "pending",
          "reviewing",
          "interviewing",
          "offered",
          "accepted",
          "rejected",
          "withdrawn",
        ] as const
      ).map((s) => [s, apps.filter((a) => statusOf(a.status) === s).length])
    ),
    fit_distribution: {
      good: evals.filter((e) => e.predicted_label === "Good Fit").length,
      potential: evals.filter((e) => e.predicted_label === "Potential Fit")
        .length,
      no_fit: evals.filter((e) => e.predicted_label === "No Fit").length,
    },
    daily,
    per_job: jobs
      .filter((j) => j.status !== "archived")
      .map((j) => ({
        id: j.id,
        title: j.title,
        status: j.status,
        deadline: j.deadline,
        view_count: j.view_count || 0,
        ...jobStatsFromCollections(apps, allEvals, j),
      }))
      .sort((a, b) => b.applications_count - a.applications_count)
      .slice(0, 10),
    upcoming_interviews: interviews
      .filter(
        (iv) =>
          iv.status === "scheduled" &&
          new Date(iv.scheduled_at).getTime() >= now - 3600000
      )
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
      .slice(0, 6)
      .map((iv) => ({
        ...iv,
        candidate_name: userNameById.get(iv.candidate_id) || "",
        job_title: jobById.get(iv.job_id)?.title || "",
      })),
    expiring_jobs: jobs
      .filter((j) => j.status === "active" && j.deadline >= today && j.deadline <= in7)
      .map((j) => ({ id: j.id, title: j.title, deadline: j.deadline })),
    recent_activity: activity,
  };
}
