import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/db/server-auth";
import type { ApplicationStatus } from "@/lib/db/types";
import { runBulkApplicationsFast } from "@/lib/hr/hr-queries";
import { jsonError } from "@/lib/hr/hr-server";
import { ALL_STATUSES, type PipelineStatus } from "@/lib/recruitment/status";

/**
 * POST /api/applications/bulk
 * Hỗ trợ 2 chế độ:
 * 1) Theo danh sách IDs (mặc định): { ids, status, rejection_reason?, note?, custom_message?, send_email? }
 * 2) Theo tiêu chí CV chưa phù hợp: { mode: "unsuitable", jobId?, fitMode: "no_fit" | "below_score", maxScore?, allowedStatuses?, excludeIds?, dryRun?, rejection_reason?, custom_message?, send_email? }
 */
export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) return jsonError("Vui lòng đăng nhập.", 401);
  if (session.user.role !== "hr") {
    return jsonError("Chức năng này chỉ dành cho Nhà tuyển dụng.", 403);
  }

  const body = (await req.json().catch(() => ({}))) as {
    mode?: "ids" | "unsuitable";
    ids?: unknown[];
    status?: string;
    rejection_reason?: string;
    note?: string;
    custom_message?: string;
    send_email?: boolean;
    jobId?: string | null;
    fitMode?: "no_fit" | "below_score";
    maxScore?: number;
    allowedStatuses?: string[];
    excludeIds?: unknown[];
    dryRun?: boolean;
  };

  if (body.mode === "unsuitable") {
    const dryRun = Boolean(body.dryRun);
    const reason =
      typeof body.rejection_reason === "string"
        ? body.rejection_reason.trim().slice(0, 200)
        : "";
    if (!dryRun && !reason) {
      return jsonError("Vui lòng chọn lý do từ chối.", 400);
    }

    const allowedStatuses = Array.isArray(body.allowedStatuses)
      ? body.allowedStatuses.filter((s): s is PipelineStatus =>
          (ALL_STATUSES as readonly string[]).includes(s)
        )
      : undefined;
    const excludeIds = Array.isArray(body.excludeIds)
      ? body.excludeIds.map((x) => Number(x)).filter(Number.isFinite)
      : undefined;

    const result = await runBulkApplicationsFast({
      hrUserId: session.user.id,
      mode: "unsuitable",
      status: "rejected",
      rejection_reason: reason || null,
      note:
        typeof body.note === "string" ? body.note.trim().slice(0, 500) : null,
      custom_message:
        typeof body.custom_message === "string"
          ? body.custom_message.trim().slice(0, 2000)
          : null,
      send_email: Boolean(body.send_email),
      jobId: body.jobId ?? "all",
      fitMode: body.fitMode === "below_score" ? "below_score" : "no_fit",
      maxScore:
        typeof body.maxScore === "number" ? body.maxScore : undefined,
      allowedStatuses,
      excludeIds,
      dryRun,
    });
    return NextResponse.json(result);
  }

  const ids = Array.isArray(body.ids)
    ? body.ids.map((x) => String(x)).slice(0, 500)
    : [];
  const to = String(body.status || "") as ApplicationStatus;
  if (!ids.length || !to) {
    return jsonError("Thiếu danh sách hồ sơ hoặc trạng thái đích.", 400);
  }
  if (!(ALL_STATUSES as readonly string[]).includes(to) || to === "withdrawn") {
    return jsonError("Trạng thái đích không hợp lệ.", 400);
  }
  const reason =
    typeof body.rejection_reason === "string"
      ? body.rejection_reason.trim().slice(0, 200)
      : "";
  if (to === "rejected" && !reason) {
    return jsonError("Vui lòng chọn lý do từ chối.", 400);
  }

  const result = await runBulkApplicationsFast({
    hrUserId: session.user.id,
    mode: "ids",
    ids,
    status: to,
    rejection_reason: reason || null,
    note: typeof body.note === "string" ? body.note.trim().slice(0, 500) : null,
    custom_message:
      typeof body.custom_message === "string"
        ? body.custom_message.trim().slice(0, 2000)
        : null,
    send_email: Boolean(body.send_email),
  });
  return NextResponse.json(result);
}
