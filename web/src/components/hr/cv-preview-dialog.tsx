"use client";

import { useState } from "react";
import {
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { FitBadge } from "@/components/hr/ui-parts";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useHrApplication } from "@/hooks/hr/use-hr-data";
import { FIT_META } from "@/lib/ai-thresholds";
import type { EnrichedApplication } from "@/lib/hr-types";
import { cn } from "@/lib/utils";

function formatAppliedAt(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CvPreviewDialog({
  open,
  onOpenChange,
  application,
  onOpenFullDetail,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  application: EnrichedApplication | null;
  onOpenFullDetail?: (appId: number) => void;
}) {
  const detailQ = useHrApplication(open && application ? application.id : null);
  const app = detailQ.data ?? application;
  const [viewMode, setViewMode] = useState<"file" | "text">("file");

  const cv = app?.cv_profile ?? null;
  const ev = app?.ai_evaluation ?? null;
  const scored = !!ev && ev.evaluation_status !== "pending_evaluation";
  const isPdf = cv?.file_type === "pdf";
  const effectiveMode = isPdf ? viewMode : "text";
  const rawText =
    app?.cv_snapshot?.raw_text?.trim() ?? app?.cv_profile?.raw_text?.trim() ?? "";

  const downloadUrl = cv
    ? `${cv.file_url}${cv.file_url.includes("?") ? "&" : "?"}download=1`
    : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setViewMode("file");
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex h-[90vh] max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl">
        <div className="shrink-0 border-b border-[#E2E8F0] bg-[#FAFBFD] px-5 py-3.5 pr-12">
          <DialogHeader className="min-w-0 text-left">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  src={app?.candidate?.avatar_url}
                  name={app?.candidate?.full_name}
                  className="size-10 shrink-0 border border-[#DCE7FB]"
                  fallbackClassName="text-[13px]"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="truncate text-[16px] font-semibold text-[#111827]">
                      {app?.candidate?.full_name ?? "Ứng viên"}
                    </DialogTitle>
                    {scored && ev && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-black/[0.06] tabular-nums"
                        style={{ color: FIT_META[ev.predicted_label].color }}
                      >
                        <Sparkles className="size-3" />
                        {Math.round(ev.match_score)}/100
                      </span>
                    )}
                    {scored && ev && (
                      <FitBadge
                        label={ev.predicted_label}
                        className="text-[10.5px] font-medium"
                      />
                    )}
                  </div>
                  <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[#64748B]">
                    <span className="truncate font-medium text-[#334155]">
                      {app?.job?.title ?? "—"}
                    </span>
                    {app?.applied_at && (
                      <span className="inline-flex items-center gap-1 text-[#64748B]">
                        <Clock className="size-3" />
                        Nộp lúc {formatAppliedAt(app.applied_at)}
                      </span>
                    )}
                  </DialogDescription>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF1F7] pt-2.5">
            <div className="flex min-w-0 items-center gap-2">
              {cv ? (
                <>
                  <FileText className="size-4 shrink-0 text-[#306BD9]" />
                  <span
                    className="max-w-[260px] truncate text-[12.5px] font-medium text-[#1E293B] sm:max-w-[360px]"
                    title={cv.file_name}
                  >
                    {cv.file_name}
                  </span>
                  <span className="rounded bg-[#EBF2FF] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#306BD9]">
                    {cv.file_type}
                  </span>
                </>
              ) : (
                <span className="text-[12.5px] text-[#64748B]">
                  Không có tệp CV đính kèm
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isPdf && (
                <div className="inline-flex rounded-full bg-[#EEF2F7] p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setViewMode("file")}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-medium transition-colors",
                      effectiveMode === "file"
                        ? "bg-white text-[#1E293B] shadow-2xs"
                        : "text-[#64748B] hover:text-[#1E293B]"
                    )}
                  >
                    Bản gốc PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("text")}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-medium transition-colors",
                      effectiveMode === "text"
                        ? "bg-white text-[#1E293B] shadow-2xs"
                        : "text-[#64748B] hover:text-[#1E293B]"
                    )}
                  >
                    Văn bản trích xuất
                  </button>
                </div>
              )}

              {onOpenFullDetail && app && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onOpenFullDetail(app.id);
                    onOpenChange(false);
                  }}
                  className="h-8 rounded-full border-[#D9D9D9] bg-white px-3 text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Xem hồ sơ 360°
                </Button>
              )}

              {cv && isPdf && (
                <a
                  href={cv.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[#D9D9D9] bg-white px-3 text-[12px] font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                >
                  <ExternalLink className="size-3.5" />
                  Mở tab mới
                </a>
              )}

              {cv && (
                <a
                  href={downloadUrl}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#306BD9] px-3.5 text-[12px] font-medium text-white transition-colors hover:bg-[#2458BD]"
                >
                  <Download className="size-3.5" />
                  Tải CV
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden bg-[#F1F5F9] p-3 sm:p-4">
          {!cv ? (
            <div className="grid h-full place-items-center rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 text-center text-[13px] text-[#64748B]">
              Không tìm thấy tệp CV cho hồ sơ ứng tuyển này.
            </div>
          ) : effectiveMode === "file" && isPdf ? (
            <iframe
              key={`preview-pdf-${app?.id}-${cv.id}`}
              title={`Xem nhanh CV ${cv.file_name}`}
              src={`${cv.file_url}#toolbar=1&navpanes=0`}
              className="size-full rounded-xl border border-[#CBD5E1] bg-white shadow-2xs"
            />
          ) : (
            <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xs">
              {!isPdf && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-[#475569]">
                  <span>
                    Tệp <strong>.{cv.file_type}</strong> không hỗ trợ xem trực tiếp dạng khung tài liệu — hiển thị nội dung trích xuất bên dưới.
                  </span>
                  <a
                    href={downloadUrl}
                    className="font-medium text-[#306BD9] hover:underline"
                  >
                    Tải file gốc &rarr;
                  </a>
                </div>
              )}
              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {!rawText && detailQ.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-[#64748B]">
                    <Loader2 className="size-4 animate-spin text-[#306BD9]" />
                    Đang tải nội dung CV...
                  </div>
                ) : rawText ? (
                  <div className="mx-auto max-w-3xl whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
                    {rawText}
                  </div>
                ) : (
                  <p className="py-12 text-center text-[13px] text-[#64748B]">
                    Chưa có nội dung văn bản trích xuất. Vui lòng tải tệp CV về máy để xem.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
