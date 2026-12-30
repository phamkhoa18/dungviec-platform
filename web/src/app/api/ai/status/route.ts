import { NextResponse } from "next/server";
import { callPythonModelInfo } from "@/lib/db/ai-client";
import { getSessionUser } from "@/lib/db/server-auth";
import { MONGODB_DB_NAME, readDb } from "@/lib/db/store";

/**
 * Trạng thái dịch vụ AI và thống kê số bản ghi trong cơ sở dữ liệu.
 * Chỉ tài khoản Nhà tuyển dụng đã đăng nhập mới được xem để không lộ thông tin hệ thống.
 */
export async function GET() {
  const sessionCtx = await getSessionUser();
  if (!sessionCtx) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }
  if (sessionCtx.user.role !== "hr") {
    return NextResponse.json(
      { error: "Chức năng chỉ dành cho tài khoản Nhà tuyển dụng." },
      { status: 403 }
    );
  }

  try {
    const modelInfo = await callPythonModelInfo();
    const db = await readDb();

    return NextResponse.json({
      status: "ok",
      ai_service: modelInfo,
      database_stats: {
        engine: `MongoDB (${MONGODB_DB_NAME})`,
        database_name: MONGODB_DB_NAME,
        collections: {
          users: db.users.length,
          companies: db.companies.length,
          jobs: db.jobs.length,
          cv_profiles: db.cv_profiles.length,
          applications: db.applications.length,
          ai_evaluations: db.ai_evaluations.length,
          candidate_profiles: db.candidate_profiles.length,
          interviews: db.interviews.length,
          application_notes: db.application_notes.length,
          notifications: db.notifications.length,
          password_resets: db.password_resets.length,
        },
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Lỗi kiểm tra AI Service.",
      },
      { status: 500 }
    );
  }
}
