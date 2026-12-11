import { fromMongoDoc, getMongoDb } from "@/lib/db/mongo-client";
import { getSessionUser } from "@/lib/db/server-auth";
import type { CandidateProfileRecord } from "@/lib/db/types";
import { listApplicationsFast } from "@/lib/hr/hr-queries";
import { jsonError } from "@/lib/hr/hr-server";
import { normalizeStatus, STATUS_META } from "@/lib/recruitment/status";

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * GET /api/applications/export?jobId=&status=&fit=&q=&unviewed=&days=&fromDate=&toDate=&sortBy=
 * Xuất danh sách ứng viên ra CSV khớp toàn bộ bộ lọc hiện tại (mở chuẩn Excel, UTF-8 BOM).
 */
export async function GET(req: Request) {
  const session = await getSessionUser();
  if (!session) return jsonError("Vui lòng đăng nhập.", 401);
  if (session.user.role !== "hr") {
    return jsonError("Chức năng này chỉ dành cho Nhà tuyển dụng.", 403);
  }

  const sp = new URL(req.url).searchParams;
  const result = await listApplicationsFast({
    userId: session.user.id,
    role: "hr",
    jobId: sp.get("jobId"),
    status: sp.get("status"),
    fit: sp.get("fit"),
    q: (sp.get("q") || "").trim(),
    unviewed: sp.get("unviewed") === "1",
    days: Math.max(0, Number(sp.get("days") || 0)),
    fromDate: sp.get("fromDate"),
    toDate: sp.get("toDate"),
    sortBy: sp.get("sortBy") || "score_desc",
    page: 1,
    limit: 0,
    compact: false,
  });

  const candidateIds = Array.from(
    new Set(result.applications.map((a) => a.candidate_id))
  );
  const profByUserId = new Map<number, CandidateProfileRecord>();
  if (candidateIds.length > 0) {
    const mdb = await getMongoDb();
    const profsRaw = await mdb
      .collection("candidate_profiles")
      .find({ user_id: { $in: candidateIds } })
      .toArray();
    for (const r of profsRaw) {
      const p = fromMongoDoc<CandidateProfileRecord>(r);
      profByUserId.set(p.user_id, p);
    }
  }

  const rows = result.applications.map((app) => {
    const u = app.candidate;
    const ev = app.ai_evaluation;
    const prof = profByUserId.get(app.candidate_id);
    const status = normalizeStatus(app.status);
    const exp = prof?.total_experience_months
      ? (prof.total_experience_months / 12).toFixed(1)
      : app.cv_profile?.years_of_experience ??
        app.cv_snapshot?.years_of_experience ??
        "";
    const edu =
      prof?.educations?.[0]?.degree ||
      app.cv_profile?.education_level ||
      app.cv_snapshot?.education_level ||
      "";
    return [
      app.id,
      u?.full_name || "",
      u?.email || "",
      u?.phone || "",
      app.job?.title || "",
      new Date(app.applied_at).toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
      }),
      STATUS_META[status].hrLabel,
      ev && ev.evaluation_status !== "pending_evaluation" ? ev.match_score : "",
      ev && ev.evaluation_status !== "pending_evaluation" ? ev.predicted_label : "",
      (ev?.matched_skills || []).join(", "),
      (ev?.missing_skills || []).join(", "),
      exp,
      edu,
      app.rating || "",
      app.rejection_reason || "",
    ];
  });

  const header = [
    "Mã đơn",
    "Họ tên",
    "Email",
    "Số điện thoại",
    "Vị trí",
    "Ngày nộp",
    "Trạng thái",
    "Điểm AI",
    "Mức phù hợp",
    "Kỹ năng khớp",
    "Kỹ năng thiếu",
    "Số năm KN",
    "Học vấn",
    "Đánh giá (sao)",
    "Lý do từ chối",
  ];
  const csv =
    "\ufeff" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="danh-sach-ung-vien-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
