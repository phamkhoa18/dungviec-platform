import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/db/server-auth";
import { getHrAnalyticsFast } from "@/lib/hr/hr-queries";
import { jsonError } from "@/lib/hr/hr-server";

/**
 * GET /api/hr/analytics?days=30 — Số liệu tổng quan cho Dashboard Nhà tuyển dụng:
 * KPI, phễu tuyển dụng, đơn theo ngày, phân bố mức phù hợp, hiệu quả từng tin,
 * lịch phỏng vấn sắp tới, tin sắp hết hạn, hoạt động gần đây, thời gian tuyển trung bình.
 */
export async function GET(req: Request) {
  const session = await getSessionUser();
  if (!session) return jsonError("Vui lòng đăng nhập.", 401);
  if (session.user.role !== "hr") {
    return jsonError("Chức năng này chỉ dành cho Nhà tuyển dụng.", 403);
  }
  const days = Math.min(
    90,
    Math.max(7, Number(new URL(req.url).searchParams.get("days") || 30))
  );
  const analytics = await getHrAnalyticsFast({
    userId: session.user.id,
    days,
  });
  return NextResponse.json(analytics);
}
