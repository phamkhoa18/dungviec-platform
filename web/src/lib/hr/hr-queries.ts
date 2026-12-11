/**
 * Truy vấn MongoDB tối ưu cho các API đọc nóng phía HR & xem CV:
 * - Chỉ nạp đúng collection và trường cần thiết (`projection`), tránh tải toàn bộ 11 collection.
 * - Dùng `Map` index để join O(1) thay vì O(N²).
 * - Đánh dấu `viewed_by_hr_at` bằng atomic `updateOne` thay cho `writeDb()`.
 */
import {
  ObjectId,
  type AnyBulkWriteOperation,
  type Db,
  type Document,
} from "mongodb";
import { POTENTIAL_THRESHOLD } from "@/lib/ai-thresholds";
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
  ApplicationStatus,
  CandidateProfileRecord,
  CompanyRecord,
  CvProfileRecord,
  FitLabel,
  InterviewRecord,
  JobRecord,
  NotificationRecord,
  StatusHistoryEntry,
  UserRecord,
} from "@/lib/db/types";
import {
  jobStatsFromCollections,
  ownsJob,
  publicCompany,
} from "@/lib/hr/hr-server";
import {
  canHrTransition,
  normalizeStatus,
  renderRejectionMessage,
  STATUS_META,
  vnToday,
  type PipelineStatus,
} from "@/lib/recruitment/status";
import {
  isDemoOrSyntheticCandidateEmail,
  isSmtpConfigured,
  sendBulkApplicationRejectionEmails,
  type RejectionEmailTarget,
} from "@/lib/services/mail-service";
import { matchesSearchQuery } from "@/lib/utils";

type SystemDoc = { _id: string; values?: Record<string, unknown> };

function dayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}

function isUnviewedByHr(
  app: Pick<ApplicationRecord, "viewed_by_hr_at" | "status">
): boolean {
  if (app.viewed_by_hr_at) return false;
  const st = normalizeStatus(app.status);
  return st !== "rejected" && st !== "withdrawn";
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

export async function allocateMongoCounterBlock(
  mdb: Db,
  key: "notifications" | "application_notes",
  count: number
): Promise<number> {
  if (count <= 0) return 0;
  const sysColl = mdb.collection<SystemDoc>(SYSTEM_COLLECTION);
  const latest = await mdb
    .collection(key)
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();
  const maxExisting = Number(latest?.id || 0);
  if (maxExisting > 0) {
    await sysColl.updateOne(
      { _id: "counters" },
      { $max: { [`values.${key}`]: maxExisting } },
      { upsert: true }
    );
  }
  const res = await sysColl.findOneAndUpdate(
    { _id: "counters" },
    { $inc: { [`values.${key}`]: count } },
    { upsert: true, returnDocument: "after" }
  );
  const values = (res?.values || {}) as Record<string, unknown>;
  const endVal = Number(values[key] || count);
  return endVal - count + 1;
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

export type HrApplicationSortBy =
  | "score_desc"
  | "score_asc"
  | "newest"
  | "oldest"
  | "rating_desc"
  | "exp_desc"
  | "skills_desc"
  | "name_asc";

export interface HrApplicationsSummary {
  totalInScope: number;
  unviewedCount: number;
  pendingCount: number;
  goodFitCount: number;
  potentialFitCount: number;
  noFitCount: number;
  unsuitablePendingCount: number;
}

const EMPTY_SUMMARY: HrApplicationsSummary = {
  totalInScope: 0,
  unviewedCount: 0,
  pendingCount: 0,
  goodFitCount: 0,
  potentialFitCount: 0,
  noFitCount: 0,
  unsuitablePendingCount: 0,
};

export interface ListApplicationsParams {
  userId: number;
  role: "hr" | "candidate";
  jobId?: string | null;
  status?: string | null;
  fit?: string | null;
  q?: string | null;
  minScore?: number;
  maxScore?: number | null;
  unviewed?: boolean;
  days?: number;
  fromDate?: string | null;
  toDate?: string | null;
  sortBy?: string | null;
  page?: number;
  limit?: number;
  compact?: boolean;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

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
    maxScore = null,
    unviewed = false,
    days = 0,
    fromDate = null,
    toDate = null,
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
        summary: EMPTY_SUMMARY,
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

  const allScopedApps = appsRaw.map((a) => fromMongoDoc<ApplicationRecord>(a));

  if (allScopedApps.length === 0) {
    return {
      applications: [],
      total: 0,
      page,
      limit: limit || 0,
      totalPages: 1,
      ...(role === "hr" ? { summary: EMPTY_SUMMARY } : {}),
    };
  }

  // Nạp đánh giá AI 1 lần cho toàn bộ phạm vi job đang chọn để tính thống kê nhanh chính xác
  const allScopedAppIds = allScopedApps.map((a) => a.id);
  const evalsRaw =
    role === "hr"
      ? await mdb
          .collection("ai_evaluations")
          .find({ application_id: { $in: allScopedAppIds } })
          .toArray()
      : [];

  const evalByAppId = new Map<number, AiEvaluationRecord>();
  for (const r of evalsRaw) {
    const ev = fromMongoDoc<AiEvaluationRecord>(r);
    evalByAppId.set(ev.application_id, ev);
  }

  const summary: HrApplicationsSummary = { ...EMPTY_SUMMARY };
  if (role === "hr") {
    summary.totalInScope = allScopedApps.length;
    for (const a of allScopedApps) {
      const st = normalizeStatus(a.status);
      if (isUnviewedByHr(a)) summary.unviewedCount += 1;
      if (st === "pending") summary.pendingCount += 1;
      const ev = evalByAppId.get(a.id);
      const scored = !!ev && ev.evaluation_status !== "pending_evaluation";
      if (scored) {
        if (ev.predicted_label === "Good Fit") summary.goodFitCount += 1;
        else if (ev.predicted_label === "Potential Fit")
          summary.potentialFitCount += 1;
        else if (ev.predicted_label === "No Fit") {
          summary.noFitCount += 1;
          if (st === "pending" || st === "reviewing") {
            summary.unsuitablePendingCount += 1;
          }
        }
      }
    }
  }

  let apps = allScopedApps;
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
      ...(role === "hr" ? { summary } : {}),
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

  const [usersRaw, cvsRaw, interviewsRaw, notesRaw] = await Promise.all([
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
      is_new: isUnviewedByHr(app),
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
      (item) =>
        !!item.ai_evaluation &&
        item.ai_evaluation.evaluation_status !== "pending_evaluation" &&
        item.ai_evaluation.match_score >= minScore
    );
  }

  if (
    maxScore !== null &&
    maxScore !== undefined &&
    Number.isFinite(maxScore) &&
    role === "hr"
  ) {
    enriched = enriched.filter(
      (item) =>
        !!item.ai_evaluation &&
        item.ai_evaluation.evaluation_status !== "pending_evaluation" &&
        item.ai_evaluation.match_score <= maxScore
    );
  }

  if (unviewed && role === "hr") {
    enriched = enriched.filter((item) => item.is_new);
  }

  if (days > 0 && role === "hr") {
    const cutoffMs = Date.now() - days * 86_400_000;
    enriched = enriched.filter(
      (item) => new Date(item.applied_at).getTime() >= cutoffMs
    );
  }

  const validFrom = fromDate && YMD_RE.test(fromDate.trim()) ? fromDate.trim() : null;
  const validTo = toDate && YMD_RE.test(toDate.trim()) ? toDate.trim() : null;
  if ((validFrom || validTo) && role === "hr") {
    const startKey = validFrom && validTo && validFrom > validTo ? validTo : validFrom;
    const endKey = validFrom && validTo && validFrom > validTo ? validFrom : validTo;
    enriched = enriched.filter((item) => {
      const dk = dayKey(item.applied_at);
      if (startKey && dk < startKey) return false;
      if (endKey && dk > endKey) return false;
      return true;
    });
  }

  const cleanQ = (q || "").trim();
  if (cleanQ && role === "hr") {
    enriched = enriched.filter((item) =>
      matchesSearchQuery(
        cleanQ,
        item.candidate?.full_name,
        item.candidate?.email,
        item.candidate?.phone,
        item.job?.title,
        item.cv_profile?.file_name,
        item.cv_profile?.cv_title,
        item.cv_profile?.education_level,
        item.cv_profile?.extracted_job_title,
        ...(item.cv_profile?.extracted_skills ?? []),
        ...(item.ai_evaluation?.matched_skills ?? []),
        ...(item.tags ?? [])
      )
    );
  }

  const isScored = (ev: AiEvaluationRecord | null) =>
    !!ev && ev.evaluation_status !== "pending_evaluation";

  // Sắp xếp toàn cục trước khi cắt trang
  enriched.sort((a, b) => {
    if (role === "candidate" || sortBy === "newest") {
      return b.applied_at.localeCompare(a.applied_at) || b.id - a.id;
    }
    if (sortBy === "oldest") {
      return a.applied_at.localeCompare(b.applied_at) || a.id - b.id;
    }
    if (sortBy === "score_asc") {
      const aScored = isScored(a.ai_evaluation);
      const bScored = isScored(b.ai_evaluation);
      if (aScored !== bScored) return aScored ? -1 : 1;
      const scoreA = aScored ? a.ai_evaluation!.match_score : Number.POSITIVE_INFINITY;
      const scoreB = bScored ? b.ai_evaluation!.match_score : Number.POSITIVE_INFINITY;
      if (scoreA !== scoreB) return scoreA - scoreB;
      return b.applied_at.localeCompare(a.applied_at) || b.id - a.id;
    }
    if (sortBy === "rating_desc") {
      return (
        (b.rating ?? 0) - (a.rating ?? 0) ||
        (b.ai_evaluation?.match_score ?? -1) -
          (a.ai_evaluation?.match_score ?? -1) ||
        b.id - a.id
      );
    }
    if (sortBy === "exp_desc") {
      return (
        (b.cv_profile?.years_of_experience ?? -1) -
          (a.cv_profile?.years_of_experience ?? -1) ||
        (b.ai_evaluation?.match_score ?? -1) -
          (a.ai_evaluation?.match_score ?? -1) ||
        b.id - a.id
      );
    }
    if (sortBy === "skills_desc") {
      return (
        (b.ai_evaluation?.matched_skills?.length ?? -1) -
          (a.ai_evaluation?.matched_skills?.length ?? -1) ||
        (b.ai_evaluation?.match_score ?? -1) -
          (a.ai_evaluation?.match_score ?? -1) ||
        b.id - a.id
      );
    }
    if (sortBy === "name_asc") {
      return (
        (a.candidate?.full_name || "").localeCompare(
          b.candidate?.full_name || "",
          "vi",
          { sensitivity: "base" }
        ) || b.id - a.id
      );
    }
    const aScored = isScored(a.ai_evaluation);
    const bScored = isScored(b.ai_evaluation);
    if (aScored !== bScored) return aScored ? -1 : 1;
    const scoreA = aScored ? a.ai_evaluation!.match_score : -1;
    const scoreB = bScored ? b.ai_evaluation!.match_score : -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.applied_at.localeCompare(a.applied_at) || b.id - a.id;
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
    ...(role === "hr" ? { summary } : {}),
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
        ? Math.max(
            0,
            (new Date(h.at).getTime() - new Date(a.applied_at).getTime()) /
              86400000
          )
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

  // Gom các thao tác chuyển trạng thái hàng loạt cùng thời điểm để nhật ký không bị lặp nhiều dòng giống nhau
  const statusBuckets = new Map<
    string,
    {
      at: string;
      to: PipelineStatus;
      items: { appId: number; candidateName: string }[];
    }
  >();
  for (const a of apps) {
    const candidateName = userNameById.get(a.candidate_id) || "Ứng viên";
    for (const h of a.status_history || []) {
      if (h.from === null) continue;
      const to = statusOf(h.to);
      const secKey = `${(h.at || "").slice(0, 19)}|${to}`;
      const existing = statusBuckets.get(secKey);
      if (existing) {
        existing.items.push({ appId: a.id, candidateName });
        if (h.at > existing.at) existing.at = h.at;
      } else {
        statusBuckets.set(secKey, {
          at: h.at,
          to,
          items: [{ appId: a.id, candidateName }],
        });
      }
    }
  }

  const groupedStatusActivities = Array.from(statusBuckets.values()).map(
    (bucket) => {
      if (bucket.items.length >= 2) {
        const label = STATUS_META[bucket.to].hrLabel;
        return {
          type: "status" as const,
          at: bucket.at,
          text:
            bucket.to === "rejected"
              ? `Đã từ chối hàng loạt ${bucket.items.length} hồ sơ`
              : `Cập nhật hàng loạt ${bucket.items.length} hồ sơ → ${label}`,
          link: `/nha-tuyen-dung/ung-vien?status=${bucket.to}`,
        };
      }
      const single = bucket.items[0];
      return {
        type: "status" as const,
        at: bucket.at,
        text: `${single.candidateName}: ${STATUS_META[bucket.to].hrLabel}`,
        link: `/nha-tuyen-dung/ung-vien?appId=${single.appId}`,
      };
    }
  );

  const activity = [
    ...apps.map((a) => ({
      type: "application" as const,
      at: a.applied_at,
      text: `${userNameById.get(a.candidate_id) || "Ứng viên"} ứng tuyển "${jobById.get(a.job_id)?.title || ""}"`,
      link: `/nha-tuyen-dung/ung-vien?appId=${a.id}`,
    })),
    ...groupedStatusActivities,
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);

  return {
    kpis: {
      active_jobs: jobs.filter((j) => j.status === "active").length,
      total_jobs: jobs.filter((j) => j.status !== "archived").length,
      total_applications: apps.length,
      new_applications_7d: apps.filter((a) => a.applied_at >= weekAgo).length,
      unviewed: apps.filter((a) => isUnviewedByHr(a)).length,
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
          iv.candidate_response !== "declined" &&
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

export interface BulkRejectPreviewItem {
  id: number;
  candidate_name: string;
  candidate_email: string;
  job_id: number;
  job_title: string;
  status: PipelineStatus;
  match_score: number;
  predicted_label: FitLabel;
  applied_at: string;
  is_demo_email: boolean;
}

export interface BulkRejectPreviewResult {
  status: "ok";
  dryRun: true;
  total_matched: number;
  protected_count: number;
  already_rejected_count: number;
  real_email_count: number;
  demo_email_count: number;
  smtp_configured: boolean;
  items: BulkRejectPreviewItem[];
}

export interface BulkUpdateResult {
  status: "ok";
  message: string;
  updated: number[];
  skipped: { id: string; reason: string }[];
  notifications_sent: number;
  emails_sent: number;
  emails_skipped_demo: number;
  emails_failed: number;
}

export interface BulkApplicationsParams {
  hrUserId: number;
  mode: "ids" | "unsuitable";
  ids?: string[];
  status: ApplicationStatus;
  rejection_reason?: string | null;
  note?: string | null;
  custom_message?: string | null;
  send_email?: boolean;
  // Tham số riêng cho chế độ lọc CV chưa phù hợp
  jobId?: string | null;
  fitMode?: "no_fit" | "below_score";
  maxScore?: number;
  allowedStatuses?: PipelineStatus[];
  excludeIds?: number[];
  dryRun?: boolean;
}

const DEFAULT_REJECTABLE_STATUSES: PipelineStatus[] = ["pending", "reviewing"];

/**
 * Xử lý cập nhật trạng thái hàng loạt hoặc từ chối hàng loạt CV chưa phù hợp trực tiếp trên MongoDB
 * (`bulkWrite` + `insertMany`) thay vì đọc/ghi toàn bộ 11 collection.
 */
export async function runBulkApplicationsFast(
  params: BulkApplicationsParams
): Promise<BulkRejectPreviewResult | BulkUpdateResult> {
  await ensureDbReady();
  const mdb = await getMongoDb();

  const { company, jobs } = await getHrCompanyAndJobs(mdb, params.hrUserId, true);
  const jobById = new Map<number, JobRecord>(jobs.map((j) => [j.id, j]));
  const ownedJobIds = jobs.map((j) => j.id);
  const companyName = company?.company_name || company?.name || "Nhà tuyển dụng";

  if (params.mode === "unsuitable") {
    let scopedJobIds = ownedJobIds;
    if (params.jobId && params.jobId !== "all") {
      scopedJobIds = jobs
        .filter((j) => String(j.id) === params.jobId || j._id === params.jobId)
        .map((j) => j.id);
    }

    if (scopedJobIds.length === 0) {
      if (params.dryRun) {
        return {
          status: "ok",
          dryRun: true,
          total_matched: 0,
          protected_count: 0,
          already_rejected_count: 0,
          real_email_count: 0,
          demo_email_count: 0,
          smtp_configured: isSmtpConfigured(),
          items: [],
        };
      }
      return {
        status: "ok",
        message: "Không có hồ sơ chưa phù hợp nào cần từ chối.",
        updated: [],
        skipped: [],
        notifications_sent: 0,
        emails_sent: 0,
        emails_skipped_demo: 0,
        emails_failed: 0,
      };
    }

    const appsRaw = await mdb
      .collection("applications")
      .find(
        { job_id: { $in: scopedJobIds } },
        { projection: { cv_snapshot: 0 } }
      )
      .toArray();
    const scopedApps = appsRaw.map((a) => fromMongoDoc<ApplicationRecord>(a));
    const scopedAppIds = scopedApps.map((a) => a.id);

    const evalsRaw = scopedAppIds.length
      ? await mdb
          .collection("ai_evaluations")
          .find({ application_id: { $in: scopedAppIds } })
          .toArray()
      : [];
    const evalByAppId = new Map<number, AiEvaluationRecord>();
    for (const r of evalsRaw) {
      const ev = fromMongoDoc<AiEvaluationRecord>(r);
      evalByAppId.set(ev.application_id, ev);
    }

    const fitMode = params.fitMode === "below_score" ? "below_score" : "no_fit";
    const threshold = Math.min(
      100,
      Math.max(1, Number(params.maxScore ?? POTENTIAL_THRESHOLD) || POTENTIAL_THRESHOLD)
    );
    const allowedSet = new Set<PipelineStatus>(
      params.allowedStatuses && params.allowedStatuses.length > 0
        ? params.allowedStatuses
        : DEFAULT_REJECTABLE_STATUSES
    );
    const excludeSet = new Set<number>(
      (params.excludeIds || []).map((x) => Number(x)).filter(Number.isFinite)
    );

    const matchedCandidates: {
      app: ApplicationRecord;
      ev: AiEvaluationRecord;
      status: PipelineStatus;
    }[] = [];
    let protectedCount = 0;
    let alreadyRejectedCount = 0;

    for (const app of scopedApps) {
      const ev = evalByAppId.get(app.id);
      if (!ev || ev.evaluation_status === "pending_evaluation") continue;

      const isUnsuitable =
        fitMode === "no_fit"
          ? ev.predicted_label === "No Fit"
          : ev.match_score < threshold;
      if (!isUnsuitable) continue;

      const st = normalizeStatus(app.status);
      if (st === "rejected" || st === "withdrawn") {
        alreadyRejectedCount += 1;
        continue;
      }
      if (!allowedSet.has(st) || !canHrTransition(st, "rejected")) {
        protectedCount += 1;
        continue;
      }
      matchedCandidates.push({ app, ev, status: st });
    }

    // Sắp xếp điểm thấp nhất trước để HR dễ rà soát
    matchedCandidates.sort(
      (a, b) =>
        a.ev.match_score - b.ev.match_score ||
        b.app.applied_at.localeCompare(a.app.applied_at)
    );

    const candIds = Array.from(
      new Set(matchedCandidates.map((x) => x.app.candidate_id))
    );
    const cvIds = Array.from(
      new Set(
        matchedCandidates
          .map((x) => x.app.cv_profile_id)
          .filter((id) => typeof id === "number")
      )
    );

    const [usersRaw, cvsRaw] = await Promise.all([
      candIds.length
        ? mdb
            .collection("users")
            .find(
              { id: { $in: candIds } },
              { projection: { id: 1, full_name: 1, email: 1 } }
            )
            .toArray()
        : Promise.resolve([]),
      cvIds.length
        ? mdb
            .collection("cv_profiles")
            .find({ id: { $in: cvIds } }, { projection: { id: 1, file_name: 1 } })
            .toArray()
        : Promise.resolve([]),
    ]);

    const userById = new Map<number, { full_name: string; email: string }>();
    for (const u of usersRaw) {
      userById.set(Number(u.id), {
        full_name: String(u.full_name || "Ứng viên"),
        email: String(u.email || ""),
      });
    }
    const cvNameById = new Map<number, string>();
    for (const c of cvsRaw) {
      cvNameById.set(Number(c.id), String(c.file_name || ""));
    }

    if (params.dryRun) {
      let realEmailCount = 0;
      let demoEmailCount = 0;
      const items: BulkRejectPreviewItem[] = matchedCandidates.map(
        ({ app, ev, status }) => {
          const u = userById.get(app.candidate_id);
          const job = jobById.get(app.job_id);
          const isDemo = isDemoOrSyntheticCandidateEmail({
            email: u?.email,
            source: app.source,
            cvFileName: cvNameById.get(app.cv_profile_id),
          });
          if (isDemo) demoEmailCount += 1;
          else realEmailCount += 1;
          return {
            id: app.id,
            candidate_name: u?.full_name || "Ứng viên",
            candidate_email: u?.email || "",
            job_id: app.job_id,
            job_title: job?.title || "",
            status,
            match_score: Math.round(ev.match_score * 10) / 10,
            predicted_label: ev.predicted_label,
            applied_at: app.applied_at,
            is_demo_email: isDemo,
          };
        }
      );

      return {
        status: "ok",
        dryRun: true,
        total_matched: items.length,
        protected_count: protectedCount,
        already_rejected_count: alreadyRejectedCount,
        real_email_count: realEmailCount,
        demo_email_count: demoEmailCount,
        smtp_configured: isSmtpConfigured(),
        items,
      };
    }

    const targets = matchedCandidates.filter((x) => !excludeSet.has(x.app.id));
    return executeBulkStatusWrite({
      mdb,
      hrUserId: params.hrUserId,
      companyName,
      targetStatus: "rejected",
      rejectionReason: params.rejection_reason || "Chưa đáp ứng kỹ năng chuyên môn",
      note: params.note || "Từ chối hàng loạt hồ sơ chưa phù hợp theo điểm AI",
      customMessage: params.custom_message,
      sendEmail: !!params.send_email,
      entries: targets.map((t) => ({
        app: t.app,
        job: jobById.get(t.app.job_id)!,
        user: userById.get(t.app.candidate_id) || null,
        cvFileName: cvNameById.get(t.app.cv_profile_id) || null,
      })),
      skipped: [],
    });
  }

  // Chế độ mặc định: cập nhật theo danh sách ids chọn thủ công (tối đa 500 hồ sơ)
  const rawIds = (params.ids || []).slice(0, 500);
  const numIds: number[] = [];
  const hexIds: ObjectId[] = [];
  for (const raw of rawIds) {
    const trimmed = String(raw).trim();
    const num = Number(trimmed);
    if (Number.isFinite(num) && num > 0 && String(num) === trimmed) {
      numIds.push(num);
    } else if (/^[0-9a-f]{24}$/i.test(trimmed)) {
      hexIds.push(new ObjectId(trimmed.toLowerCase()));
    }
  }

  const orClauses: Document[] = [];
  if (numIds.length) orClauses.push({ id: { $in: numIds } });
  if (hexIds.length) orClauses.push({ _id: { $in: hexIds } });

  const appsRaw = orClauses.length
    ? await mdb
        .collection("applications")
        .find(
          orClauses.length === 1 ? orClauses[0] : { $or: orClauses },
          { projection: { cv_snapshot: 0 } }
        )
        .toArray()
    : [];

  const appByKey = new Map<string, ApplicationRecord>();
  for (const r of appsRaw) {
    const app = fromMongoDoc<ApplicationRecord>(r);
    appByKey.set(String(app.id), app);
    appByKey.set(app._id, app);
  }

  const targetStatus = normalizeStatus(params.status);
  const validApps: ApplicationRecord[] = [];
  const seenAppIds = new Set<number>();
  const skipped: { id: string; reason: string }[] = [];

  for (const id of rawIds) {
    const app = appByKey.get(String(id).trim());
    const job = app ? jobById.get(app.job_id) : null;
    if (!app || !job) {
      skipped.push({ id: String(id), reason: "Không có quyền" });
      continue;
    }
    if (seenAppIds.has(app.id)) continue;
    seenAppIds.add(app.id);

    const from = normalizeStatus(app.status);
    if (from === targetStatus) continue;
    if (!canHrTransition(from, targetStatus)) {
      skipped.push({
        id: String(id),
        reason: "Không thể chuyển từ trạng thái hiện tại",
      });
      continue;
    }
    validApps.push(app);
  }

  const candIds = Array.from(new Set(validApps.map((a) => a.candidate_id)));
  const cvIds = Array.from(
    new Set(
      validApps
        .map((a) => a.cv_profile_id)
        .filter((id) => typeof id === "number")
    )
  );
  const [usersRaw, cvsRaw] = await Promise.all([
    candIds.length
      ? mdb
          .collection("users")
          .find(
            { id: { $in: candIds } },
            { projection: { id: 1, full_name: 1, email: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
    cvIds.length
      ? mdb
          .collection("cv_profiles")
          .find({ id: { $in: cvIds } }, { projection: { id: 1, file_name: 1 } })
          .toArray()
      : Promise.resolve([]),
  ]);

  const userById = new Map<number, { full_name: string; email: string }>();
  for (const u of usersRaw) {
    userById.set(Number(u.id), {
      full_name: String(u.full_name || "Ứng viên"),
      email: String(u.email || ""),
    });
  }
  const cvNameById = new Map<number, string>();
  for (const c of cvsRaw) {
    cvNameById.set(Number(c.id), String(c.file_name || ""));
  }

  return executeBulkStatusWrite({
    mdb,
    hrUserId: params.hrUserId,
    companyName,
    targetStatus,
    rejectionReason: params.rejection_reason || null,
    note: params.note || "Cập nhật hàng loạt",
    customMessage: params.custom_message,
    sendEmail: !!params.send_email,
    entries: validApps.map((app) => ({
      app,
      job: jobById.get(app.job_id)!,
      user: userById.get(app.candidate_id) || null,
      cvFileName: cvNameById.get(app.cv_profile_id) || null,
    })),
    skipped,
  });
}

async function executeBulkStatusWrite(params: {
  mdb: Db;
  hrUserId: number;
  companyName: string;
  targetStatus: PipelineStatus;
  rejectionReason: string | null;
  note: string;
  customMessage?: string | null;
  sendEmail: boolean;
  entries: {
    app: ApplicationRecord;
    job: JobRecord;
    user: { full_name: string; email: string } | null;
    cvFileName: string | null;
  }[];
  skipped: { id: string; reason: string }[];
}): Promise<BulkUpdateResult> {
  const {
    mdb,
    hrUserId,
    companyName,
    targetStatus,
    rejectionReason,
    note,
    customMessage,
    sendEmail,
    entries,
    skipped,
  } = params;

  if (entries.length === 0) {
    return {
      status: "ok",
      message:
        skipped.length > 0
          ? `Không có hồ sơ hợp lệ được cập nhật (bỏ qua ${skipped.length}).`
          : "Không có hồ sơ nào cần cập nhật.",
      updated: [],
      skipped,
      notifications_sent: 0,
      emails_sent: 0,
      emails_skipped_demo: 0,
      emails_failed: 0,
    };
  }

  const nowIso = new Date().toISOString();
  const effectiveReason =
    targetStatus === "rejected" ? rejectionReason || "Lý do khác" : null;

  const bulkOps: AnyBulkWriteOperation<Document>[] = [];
  const notifDrafts: Omit<NotificationRecord, "_id" | "id">[] = [];
  const emailTargets: RejectionEmailTarget[] = [];
  let emailsSkippedDemo = 0;

  for (const { app, job, user, cvFileName } of entries) {
    const from = normalizeStatus(app.status);
    const historyEntry: StatusHistoryEntry = {
      from,
      to: targetStatus,
      by_user_id: hrUserId,
      by_role: "hr",
      at: nowIso,
      note: note || null,
    };
    const nextHistory = [...(app.status_history || []), historyEntry];

    const setPatch: Record<string, unknown> = {
      status: targetStatus,
      updated_at: nowIso,
      status_history: nextHistory,
    };
    if (!app.viewed_by_hr_at) {
      setPatch.viewed_by_hr_at = nowIso;
    }
    if (targetStatus === "rejected") {
      setPatch.rejection_reason = effectiveReason;
    } else if (from === "rejected") {
      setPatch.rejection_reason = null;
    }

    bulkOps.push({
      updateOne: {
        filter: { id: app.id },
        update: { $set: setPatch },
      },
    });

    const notifBody =
      targetStatus === "rejected"
        ? renderRejectionMessage({
            template: customMessage,
            candidateName: user?.full_name,
            jobTitle: job.title,
            companyName,
          })
        : targetStatus === "offered"
          ? "Chúc mừng! Nhà tuyển dụng gửi đề nghị nhận việc. Vui lòng kiểm tra và phản hồi."
          : targetStatus === "accepted"
            ? "Chúc mừng bạn đã trúng tuyển!"
            : `Trạng thái hồ sơ đã chuyển sang "${STATUS_META[targetStatus].candidateLabel}".`;

    notifDrafts.push({
      user_id: app.candidate_id,
      type: "application_status",
      title: `Hồ sơ "${job.title}": ${STATUS_META[targetStatus].candidateLabel}`,
      body: notifBody,
      link: "/ung-vien/tai-khoan?tab=applications",
      read: false,
      created_at: nowIso,
    });

    if (targetStatus === "rejected" && sendEmail) {
      const isDemo = isDemoOrSyntheticCandidateEmail({
        email: user?.email,
        source: app.source,
        cvFileName,
      });
      if (isDemo || !user?.email) {
        emailsSkippedDemo += 1;
      } else {
        emailTargets.push({
          to: user.email,
          candidateName: user.full_name || "bạn",
          jobTitle: job.title,
          companyName,
          customMessage,
        });
      }
    }
  }

  await mdb.collection("applications").bulkWrite(bulkOps, { ordered: false });

  // Khi từ chối hàng loạt, tự động hủy mọi lịch phỏng vấn đang chờ của các hồ sơ đó
  const updated = entries.map((e) => e.app.id);
  if (targetStatus === "rejected" && updated.length > 0) {
    await mdb.collection("interviews").updateMany(
      { application_id: { $in: updated }, status: "scheduled" },
      { $set: { status: "cancelled", updated_at: nowIso } }
    );
  }

  const startNotifId = await allocateMongoCounterBlock(
    mdb,
    "notifications",
    notifDrafts.length
  );
  const notifDocs = notifDrafts.map((draft, idx) =>
    toMongoDoc({
      _id: generateObjectId(),
      id: startNotifId + idx,
      ...draft,
    })
  );
  if (notifDocs.length > 0) {
    await mdb.collection("notifications").insertMany(notifDocs, { ordered: false });
  }

  let emailsSent = 0;
  let emailsFailed = 0;
  if (targetStatus === "rejected" && sendEmail && emailTargets.length > 0) {
    const mailRes = await sendBulkApplicationRejectionEmails(emailTargets);
    emailsSent = mailRes.sent;
    emailsFailed = mailRes.failed;
  }

  const parts: string[] = [];
  if (targetStatus === "rejected") {
    parts.push(`Đã từ chối ${updated.length} hồ sơ`);
    parts.push(`gửi ${notifDocs.length} thông báo hệ thống`);
    if (sendEmail) {
      if (emailsSent > 0) parts.push(`${emailsSent} email thật`);
      if (emailsSkippedDemo > 0) {
        parts.push(`bỏ qua gửi SMTP cho ${emailsSkippedDemo} hồ sơ mẫu`);
      }
      if (emailsFailed > 0) parts.push(`${emailsFailed} email lỗi`);
    }
  } else {
    parts.push(
      `Đã cập nhật ${updated.length} hồ sơ${skipped.length ? `, bỏ qua ${skipped.length}` : ""}`
    );
  }

  return {
    status: "ok",
    message: `${parts.join(" · ")}.`,
    updated,
    skipped,
    notifications_sent: notifDocs.length,
    emails_sent: emailsSent,
    emails_skipped_demo: emailsSkippedDemo,
    emails_failed: emailsFailed,
  };
}
