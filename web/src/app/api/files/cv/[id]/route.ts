import fs from "fs";
import { getSessionUser } from "@/lib/db/server-auth";
import { resolveCvDiskPath } from "@/lib/files/cv-storage";
import { getCvForDownloadFast } from "@/lib/hr/hr-queries";

/**
 * GET /api/files/cv/[id] — Tải/xem tệp CV có kiểm tra quyền:
 * chủ sở hữu CV, hoặc Nhà tuyển dụng có đơn ứng tuyển dùng CV này vào tin của công ty mình.
 */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser();
  if (!session) return new Response("Vui lòng đăng nhập.", { status: 401 });
  const { id } = await context.params;
  const res = await getCvForDownloadFast({
    cvIdRaw: id,
    userId: session.user.id,
    role: session.user.role,
  });
  if (res.status !== 200) {
    return new Response(res.error, { status: res.status });
  }
  const cv = res.cv;

  const disk = resolveCvDiskPath(cv);
  if (!disk) return new Response("Tệp CV không còn tồn tại.", { status: 404 });
  const data = fs.readFileSync(disk);
  const download = new URL(req.url).searchParams.get("download") === "1";
  const type =
    cv.file_type === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/pdf";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${download || cv.file_type === "docx" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(cv.file_name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
