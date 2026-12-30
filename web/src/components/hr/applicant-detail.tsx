"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Undo2,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { ScoreRing } from "@/components/shared/brand";
import { UserAvatar } from "@/components/shared/user-avatar";
import { FitBadge, Panel, StatusBadge } from "@/components/hr/ui-parts";
import {
  InterviewDialog,
  InterviewFeedbackDialog,
} from "@/components/hr/interview-dialog";
import { CvPreviewDialog } from "@/components/hr/cv-preview-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  interviewIcsUrl,
  useAddNote,
  useDeleteNote,
  useHrApplication,
  useNotes,
  useReEvaluate,
  useUpdateApplication,
  useUpdateInterview,
} from "@/hooks/hr/use-hr-data";
import { FIT_META } from "@/lib/ai-thresholds";
import {
  STATUS_META,
  toHrStatus,
  type EnrichedApplication,
  type HrStatus,
} from "@/lib/hr-types";
import {
  HR_TRANSITIONS,
  REJECTION_REASONS,
  STATUS_META as SHARED_STATUS_META,
} from "@/lib/recruitment/status";
import type { AiEvaluationRecord, InterviewRecord } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/** Chia đều phần trăm bằng quy tắc số dư lớn nhất để tổng luôn đạt đúng 100%. */
function distributePercentages(
  values: [number, number, number]
): [number, number, number] {
  const scaled = values.map((v) => (v <= 1 ? v * 100 : v));
  const totalRaw = scaled.reduce((a, b) => a + b, 0);
  if (totalRaw <= 0) return [0, 0, 0];
  const normalized = scaled.map((v) => (v / totalRaw) * 100);
  const floored = normalized.map((v) => Math.floor(v));
  const remainder = 100 - floored.reduce((a, b) => a + b, 0);
  const order = normalized
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder; i++) {
    floored[order[i % order.length].idx] += 1;
  }
  return floored as [number, number, number];
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const SUGGESTED_TAGS = [
  "Ưu tiên phỏng vấn",
  "Kỹ thuật tốt",
  "Tiếng Anh tốt",
  "Cần thương lượng lương",
  "Lưu ứng viên tiềm năng",
];

/* ---------------------------------------------------------------- TAB 1: ĐÁNH GIÁ AI */
function ProbBar({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12px]">
        <span className="font-medium text-[#475569]">{label}</span>
        <span className="font-semibold text-[#111827] tabular-nums">
          {value}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#EEF1F6]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function SkillChips({
  title,
  skills,
  tone,
  empty,
}: {
  title: string;
  skills: string[];
  tone: "match" | "missing";
  empty: string;
}) {
  return (
    <div>
      <p className="mb-2 text-[12.5px] font-semibold text-[#334155]">
        {title}{" "}
        <span className="font-normal text-[#64748B]">({skills.length})</span>
      </p>
      {skills.length === 0 ? (
        <p className="text-[12.5px] text-[#64748B]">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <span
              key={s}
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[12px] font-medium",
                tone === "match"
                  ? "bg-[#F0FDF4] text-[#15803D] ring-1 ring-[#BBF7D0]"
                  : "bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-[#FECACA]"
              )}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function AiTab({ app }: { app: EnrichedApplication }) {
  const reEval = useReEvaluate();
  const ev: AiEvaluationRecord | null = app.ai_evaluation;
  const pending = !ev || ev.evaluation_status === "pending_evaluation";
  const ocr =
    ev?.evaluation_status === "ocr_required" || app.cv_profile?.ocr_required;

  async function rerun() {
    try {
      const res = await reEval.mutateAsync(app.id);
      toast.success(res.message || "Đã chấm điểm lại bằng AI.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không chấm điểm lại được."
      );
    }
  }

  const totalReqSkills =
    (ev?.matched_skills.length ?? 0) + (ev?.missing_skills.length ?? 0);

  return (
    <Panel className="p-4 sm:p-5">
      {app.ai_is_stale && (
        <div
          role="alert"
          className="mb-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#92400E]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#D97706]" />
            <span>
              <strong>Tin tuyển dụng đã thay đổi</strong> sau lần chấm điểm này.
              Bấm &ldquo;Chấm lại&rdquo; để cập nhật theo JD mới nhất.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={rerun}
            disabled={reEval.isPending}
            className="h-7.5 shrink-0 rounded-lg bg-[#D97706] px-3 text-[12px] font-medium text-white hover:bg-[#B45309]"
          >
            Chấm lại ngay
          </Button>
        </div>
      )}

      {ocr && (
        <div
          role="alert"
          className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] text-[#92400E] ring-1 ring-[#FDE68A]"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          CV dạng ảnh không đọc được chữ rõ ràng. Điểm AI có thể thiếu chính xác,
          vui lòng kiểm tra thêm tab Hồ sơ CV.
        </div>
      )}

      {pending ? (
        <div className="space-y-3 py-4" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[13.5px] font-medium text-[#306BD9]">
              <Loader2 className="size-4 animate-spin" />
              AI đang phân tích hồ sơ…
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={rerun}
              disabled={reEval.isPending}
              className="h-8 rounded-full border-[#BFDBFE] bg-[#F5F9FF] px-3 text-[12px] font-medium text-[#306BD9]"
            >
              <RefreshCw className="size-3.5" />
              Chấm điểm ngay
            </Button>
          </div>
          <div className="h-2.5 animate-pulse rounded-full bg-[#EEF1F6]" />
          <div className="h-2.5 w-4/5 animate-pulse rounded-full bg-[#EEF1F6]" />
        </div>
      ) : (
        ev && (
          <div className="space-y-4">
            {/* Tóm tắt điểm AI 1 hàng gọn */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EEF2F7] bg-[#F8FAFC] px-4 py-3">
              <div className="flex items-center gap-3.5">
                <ScoreRing
                  value={Math.round(ev.match_score)}
                  color={FIT_META[ev.predicted_label].color}
                  size={72}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <FitBadge
                      label={ev.predicted_label}
                      className="text-[12px] font-medium"
                    />
                    {totalReqSkills > 0 && (
                      <span className="text-[12.5px] font-medium text-[#334155]">
                        Khớp {ev.matched_skills.length}/{totalReqSkills} kỹ năng
                        yêu cầu
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#64748B]">
                    Điểm phù hợp AI: {Math.round(ev.match_score)}/100 · Cập nhật{" "}
                    {formatShortDate(ev.created_at)}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={rerun}
                disabled={reEval.isPending}
                className="h-8 rounded-full border-[#D9D9D9] bg-white px-3 text-[12px] font-medium text-[#334155] hover:border-[#306BD9] hover:bg-[#F5F9FF] hover:text-[#306BD9]"
              >
                {reEval.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Chấm lại
              </Button>
            </div>

            {/* 2 cột kỹ năng khớp / thiếu */}
            <div className="grid gap-4 sm:grid-cols-2">
              <SkillChips
                title="Kỹ năng đáp ứng"
                skills={ev.matched_skills}
                tone="match"
                empty="Chưa khớp kỹ năng bắt buộc nào."
              />
              <SkillChips
                title="Kỹ năng còn thiếu"
                skills={ev.missing_skills}
                tone="missing"
                empty="Đáp ứng đầy đủ kỹ năng yêu cầu."
              />
            </div>

            {/* Nhận xét AI gọn */}
            {ev.explanation && (
              <div className="rounded-xl border border-[#DCE7F9] bg-[#F5F9FF]/80 px-3.5 py-3 text-[12.5px] leading-relaxed text-[#1E3A8A]">
                <span className="font-semibold text-[#306BD9]">
                  Nhận xét AI:{" "}
                </span>
                {ev.explanation}
              </div>
            )}

            {/* Chi tiết xác suất mô hình & lịch sử (thu gọn mặc định) */}
            <details className="group rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-2.5 text-[12px]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium text-[#475569] select-none">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-[#306BD9]" />
                  Chi tiết xác suất mô hình AI
                  {ev.history && ev.history.length > 0
                    ? ` & lịch sử (${ev.history.length})`
                    : ""}
                </span>
                <ChevronDown className="size-4 text-[#94A3B8] transition-transform group-open:rotate-180" />
              </summary>

              <div className="mt-3 space-y-3 border-t border-[#E2E8F0] pt-3">
                {(() => {
                  const [pGood, pPotential, pNoFit] = distributePercentages([
                    ev.prob_good,
                    ev.prob_potential,
                    ev.prob_no_fit,
                  ]);
                  return (
                    <div className="space-y-2">
                      <ProbBar
                        label="Xác suất Rất phù hợp"
                        value={pGood}
                        color={FIT_META["Good Fit"].color}
                      />
                      <ProbBar
                        label="Xác suất Tiềm năng"
                        value={pPotential}
                        color={FIT_META["Potential Fit"].color}
                      />
                      <ProbBar
                        label="Xác suất Chưa phù hợp"
                        value={pNoFit}
                        color={FIT_META["No Fit"].color}
                      />
                    </div>
                  );
                })()}

                {ev.history && ev.history.length > 0 && (
                  <div className="space-y-1.5 border-t border-[#E2E8F0] pt-2.5">
                    <p className="text-[11.5px] font-semibold text-[#475569]">
                      Lịch sử chấm điểm trước ({ev.history.length} lần)
                    </p>
                    <ul className="space-y-1 text-[#64748B]">
                      {ev.history.map((h, i) => (
                        <li
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
                        >
                          <span>
                            Điểm:{" "}
                            <strong className="text-[#111827]">
                              {h.match_score}
                            </strong>{" "}
                            (
                            {FIT_META[h.predicted_label]?.label ??
                              h.predicted_label}
                            )
                          </span>
                          <span>{formatDateTime(h.at)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </details>

            <p className="text-[11px] text-[#94A3B8]">
              AI hỗ trợ sàng lọc nhanh; quyết định tuyển dụng cuối cùng thuộc về
              Nhà tuyển dụng.
            </p>
          </div>
        )
      )}
    </Panel>
  );
}

/* ---------------------------------------------------------------- TAB 2: HỒ SƠ CV (GỘP CV GỐC + TRÍCH XUẤT + THƯ GIỚI THIỆU) */
function CvProfileTab({
  app,
  loading = false,
}: {
  app: EnrichedApplication;
  loading?: boolean;
}) {
  const cv = app.cv_profile;
  const isPdf = cv?.file_type === "pdf";
  const [viewMode, setViewMode] = useState<"file" | "text">("file");
  const effectiveMode = isPdf ? viewMode : "text";
  const rawText =
    app.cv_snapshot?.raw_text?.trim() ??
    app.cv_profile?.raw_text?.trim() ??
    "";

  const downloadUrl = cv
    ? `${cv.file_url}${cv.file_url.includes("?") ? "&" : "?"}download=1`
    : "";

  return (
    <div className="space-y-3.5">
      {app.cover_letter && (
        <Panel className="p-4">
          <p className="mb-1.5 text-[12px] font-semibold text-[#334155]">
            Thư giới thiệu của ứng viên
          </p>
          <p className="text-[13px] leading-relaxed whitespace-pre-line text-[#475569]">
            {app.cover_letter}
          </p>
        </Panel>
      )}

      {!cv ? (
        <Panel className="p-5 text-[13px] text-[#64748B]">
          Không tìm thấy tệp CV đính kèm của hồ sơ này.
        </Panel>
      ) : (
        <Panel className="flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F2F6] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="size-4 shrink-0 text-[#306BD9]" />
              <span
                className="max-w-[220px] truncate text-[13px] font-semibold text-[#111827] sm:max-w-[300px]"
                title={cv.file_name}
              >
                {cv.file_name}
              </span>
              <span className="rounded bg-[#EBF2FF] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#306BD9]">
                {cv.file_type}
              </span>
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
              {isPdf && (
                <a
                  href={cv.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[#D9D9D9] bg-white px-3 text-[12px] font-medium text-[#334155] hover:bg-[#F5F7FB]"
                >
                  <ExternalLink className="size-3.5" />
                  Mở tab mới
                </a>
              )}
              <a
                href={downloadUrl}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#306BD9] px-3.5 text-[12px] font-medium text-white hover:bg-[#2458BD]"
              >
                <Download className="size-3.5" />
                Tải CV
              </a>
            </div>
          </div>

          <div className="p-4">
            {effectiveMode === "file" && isPdf ? (
              <iframe
                title={`CV ${cv.file_name}`}
                src={`${cv.file_url}#toolbar=0&navpanes=0`}
                className="h-[580px] w-full rounded-xl border border-[#E5E7EB] bg-[#F4F6FA]"
              />
            ) : !rawText && loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[#64748B]">
                <Loader2 className="size-4 animate-spin text-[#306BD9]" />
                Đang tải nội dung trích xuất...
              </div>
            ) : rawText ? (
              <div className="max-h-[560px] overflow-y-auto rounded-xl border border-[#F0F2F6] bg-[#FAFBFD] p-4 text-[13px] leading-relaxed whitespace-pre-line text-[#334155]">
                {rawText}
              </div>
            ) : (
              <p className="py-8 text-center text-[13px] text-[#64748B]">
                Chưa có nội dung trích xuất cho tệp CV này. Vui lòng tải CV về
                máy để xem.
              </p>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- TAB 3: PHỎNG VẤN */
function InterviewsTab({
  app,
  canSchedule,
  onScheduleNew,
  onEditInterview,
  onOpenScorecard,
}: {
  app: EnrichedApplication;
  canSchedule: boolean;
  onScheduleNew: () => void;
  onEditInterview: (iv: InterviewRecord) => void;
  onOpenScorecard: (iv: InterviewRecord) => void;
}) {
  const updateInterview = useUpdateInterview();
  const interviews = app.interviews ?? [];

  async function cancelInterview(iv: InterviewRecord) {
    if (!window.confirm("Bạn có chắc chắn muốn hủy buổi phỏng vấn này?"))
      return;
    try {
      await updateInterview.mutateAsync({ id: iv.id, status: "cancelled" });
      toast.success("Đã hủy lịch phỏng vấn.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hủy lịch.");
    }
  }

  const statusBadge: Record<string, { label: string; cls: string }> = {
    scheduled: {
      label: "Chờ UV xác nhận",
      cls: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
    },
    confirmed: {
      label: "Đã xác nhận",
      cls: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
    },
    reschedule_requested: {
      label: "UV xin đổi lịch",
      cls: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
    },
    declined: {
      label: "UV từ chối",
      cls: "bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]",
    },
    completed: {
      label: "Đã hoàn thành",
      cls: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    },
    cancelled: {
      label: "Đã hủy",
      cls: "bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]",
    },
    no_show: {
      label: "Vắng mặt",
      cls: "bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]",
    },
  };

  return (
    <Panel className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-[#111827]">
            <CalendarClock className="size-4 text-[#306BD9]" />
            Lịch phỏng vấn &amp; Phiếu đánh giá ({interviews.length})
          </h3>
          <p className="text-[12px] text-[#64748B]">
            Đặt lịch phỏng vấn và ghi nhận đánh giá sau buổi trao đổi
          </p>
        </div>
        <Button
          type="button"
          onClick={onScheduleNew}
          disabled={!canSchedule}
          title={
            !canSchedule
              ? "Hồ sơ đã kết thúc quy trình, không thể tạo lịch phỏng vấn mới"
              : undefined
          }
          className="h-8.5 rounded-full bg-[#306BD9] px-3.5 text-[12px] font-medium text-white hover:bg-[#2458BD] disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          Tạo lịch phỏng vấn
        </Button>
      </div>

      {interviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] py-9 text-center">
          <CalendarClock className="mx-auto size-8 text-[#94A3B8]" />
          <p className="mt-2 text-[13.5px] font-semibold text-[#334155]">
            Chưa có buổi phỏng vấn nào
          </p>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Khi đặt lịch phỏng vấn, hồ sơ tự chuyển sang vòng Phỏng vấn và thông
            báo cho ứng viên.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {interviews.map((iv) => {
            const stKey =
              iv.status === "scheduled" && iv.candidate_response !== "pending"
                ? iv.candidate_response === "accepted"
                  ? "confirmed"
                  : iv.candidate_response
                : iv.status;
            const st = statusBadge[stKey] ?? statusBadge.scheduled;
            return (
              <div
                key={iv.id}
                className="rounded-xl border border-[#DCE7F9] bg-[#F8FAFF] p-3.5 text-[12.5px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#1E3A8A]">
                      {formatDateTime(iv.scheduled_at)}
                    </span>
                    <span className="text-[#64748B]">
                      ({iv.duration_min} phút)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#306BD9] shadow-2xs">
                      {iv.mode === "online" ? (
                        <Video className="size-3" />
                      ) : (
                        <MapPin className="size-3" />
                      )}
                      {iv.mode === "online" ? "Trực tuyến" : "Trực tiếp"}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.cls}`}
                    >
                      {st.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-7.5 rounded-lg border-[#BFDBFE] bg-white px-2.5 text-[11.5px] font-medium text-[#306BD9] hover:bg-[#EFF6FF] hover:text-[#306BD9]"
                    >
                      <a href={interviewIcsUrl(iv.id)}>
                        <Download className="size-3" />
                        .ics
                      </a>
                    </Button>
                    {iv.status === "scheduled" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onEditInterview(iv)}
                        className="h-7.5 rounded-lg border-[#D9D9D9] bg-white px-2.5 text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                      >
                        Đổi lịch
                      </Button>
                    )}
                    {(iv.status === "scheduled" || iv.status === "completed") && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onOpenScorecard(iv)}
                        className="h-7.5 rounded-lg bg-[#16A34A] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#15803D]"
                      >
                        {iv.feedback ? "Sửa phiếu điểm" : "Ghi phiếu đánh giá"}
                      </Button>
                    )}
                    {iv.status === "scheduled" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => cancelInterview(iv)}
                        className="h-7.5 rounded-lg border-[#FECACA] bg-white px-2.5 text-[11.5px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                      >
                        Hủy
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-2 text-[#334155]">
                  <span className="font-medium">
                    {iv.mode === "online" ? "Link phòng họp:" : "Địa điểm:"}
                  </span>{" "}
                  {iv.location}
                  {iv.interviewer ? (
                    <>
                      {" "}
                      · <span className="font-medium">Người phỏng vấn:</span>{" "}
                      {iv.interviewer}
                    </>
                  ) : null}
                </p>

                {iv.candidate_note && (
                  <p className="mt-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[12px] text-[#0369A1]">
                    <span className="font-medium">Phản hồi từ ứng viên:</span>{" "}
                    {iv.candidate_note}
                  </p>
                )}

                {iv.feedback && (
                  <div className="mt-3 rounded-xl border border-[#BBF7D0] bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#15803D]">
                        Phiếu đánh giá · Tổng: {iv.feedback.overall}/5 sao
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                          iv.feedback.result === "pass"
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : iv.feedback.result === "consider"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#FEE2E2] text-[#B91C1C]"
                        )}
                      >
                        {iv.feedback.result === "pass"
                          ? "Đạt yêu cầu"
                          : iv.feedback.result === "consider"
                            ? "Cân nhắc"
                            : "Không đạt"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#64748B]">
                      Chuyên môn:{" "}
                      <strong className="text-[#334155]">
                        {iv.feedback.technical}/5
                      </strong>{" "}
                      · Giao tiếp:{" "}
                      <strong className="text-[#334155]">
                        {iv.feedback.communication}/5
                      </strong>{" "}
                      · Văn hóa:{" "}
                      <strong className="text-[#334155]">
                        {iv.feedback.culture_fit}/5
                      </strong>
                    </p>
                    {iv.feedback.comment && (
                      <p className="mt-1 text-[12px] text-[#334155]">
                        {iv.feedback.comment}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/* ---------------------------------------------------------------- TAB 4: GHI CHÚ & LỊCH SỬ */
function ActivityNotesTab({ app }: { app: EnrichedApplication }) {
  const notesQ = useNotes(app.id);
  const addNote = useAddNote();
  const deleteNote = useDeleteNote();
  const [draft, setDraft] = useState("");

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    try {
      await addNote.mutateAsync({ appId: app.id, content: draft.trim() });
      setDraft("");
      toast.success("Đã thêm ghi chú nội bộ.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể thêm ghi chú."
      );
    }
  }

  const notes = notesQ.data ?? app.notes ?? [];
  const history = app.status_history ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel className="p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-[#111827]">
          <MessageSquarePlus className="size-4 text-[#306BD9]" />
          Ghi chú nội bộ ({notes.length})
        </h3>
        <p className="mb-3 text-[12px] text-[#64748B]">
          Chỉ hiển thị trong nội bộ công ty, ứng viên không nhìn thấy.
        </p>

        <form onSubmit={submitNote} className="space-y-2.5">
          <Textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nhập nhận xét về hồ sơ, mức lương kỳ vọng hoặc ấn tượng phỏng vấn..."
            className="rounded-xl text-[13px]"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={!draft.trim() || addNote.isPending}
              className="h-8.5 rounded-full bg-[#306BD9] px-4 text-[12px] font-medium text-white hover:bg-[#2458BD]"
            >
              {addNote.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Lưu ghi chú
            </Button>
          </div>
        </form>

        <div className="mt-4 space-y-2.5">
          {notes.map((n) => (
            <div
              key={n.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12.5px]"
            >
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="font-semibold text-[#334155]">
                  {n.author_name}
                </span>
                <div className="flex items-center gap-2">
                  <span>{formatDateTime(n.created_at)}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      deleteNote.mutate({ appId: app.id, noteId: n.id })
                    }
                    className="size-6 text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                    title="Xóa ghi chú"
                    aria-label="Xóa ghi chú"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
              <p className="mt-1 whitespace-pre-line text-[#222222]">
                {n.content}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-[14.5px] font-semibold text-[#111827]">
          <History className="size-4 text-[#306BD9]" />
          Lịch sử xử lý hồ sơ
        </h3>
        <p className="mb-3 text-[12px] text-[#64748B]">
          Toàn bộ quá trình chuyển trạng thái hồ sơ
        </p>

        {history.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-[#94A3B8]">
            Chưa có lịch sử chuyển trạng thái.
          </p>
        ) : (
          <ol className="space-y-3 border-l-2 border-[#DCE7F9] pl-4">
            {[...history].reverse().map((h, i) => {
              const toSt = toHrStatus(h.to);
              return (
                <li key={i} className="relative text-[12.5px]">
                  <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#306BD9]" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#111827]">
                      {h.from
                        ? `${STATUS_META[toHrStatus(h.from)].label} → `
                        : ""}
                      <span className="text-[#306BD9]">
                        {STATUS_META[toSt].label}
                      </span>
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      {formatDateTime(h.at)}
                    </span>
                  </div>
                  {h.note && (
                    <p className="mt-0.5 text-[12px] text-[#475569]">
                      {h.note}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Panel>
    </div>
  );
}

/* ---------------------------------------------------------------- TỔNG HỢP 360° */
export function ApplicantDetail({
  app: initialApp,
  appId,
  hideJobTitle = false,
}: {
  app?: EnrichedApplication | null;
  appId?: number | null;
  hideJobTitle?: boolean;
}) {
  const targetId = appId ?? initialApp?.id ?? null;
  // Gọi API chi tiết để lấy raw_text/notes đầy đủ & tự động đánh dấu "NTD đã xem" lần đầu mở
  const detailQ = useHrApplication(targetId);
  const app = detailQ.data ?? initialApp ?? null;

  const updateApp = useUpdateApplication();

  const [activeTab, setActiveTab] = useState<
    "ai" | "cv" | "interviews" | "activity"
  >("ai");

  const [interviewDialogOpen, setInterviewDialogOpen] = useState(false);
  const [editingInterview, setEditingInterview] =
    useState<InterviewRecord | null>(null);
  const [scorecardInterview, setScorecardInterview] =
    useState<InterviewRecord | null>(null);

  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState<string>(REJECTION_REASONS[0]);
  const [rejectNote, setRejectNote] = useState<string>("");
  const [tagDraft, setTagDraft] = useState<string>("");
  const [tagPopoverOpen, setTagPopoverOpen] = useState(false);
  const [cvPreviewOpen, setCvPreviewOpen] = useState(false);

  if (!app) {
    if (detailQ.isLoading) {
      return <Skeleton className="h-[520px] rounded-2xl" />;
    }
    return null;
  }

  const currentApp = app;
  const c = currentApp.candidate;
  const currentStatus = toHrStatus(currentApp.status);
  const allowedNext = HR_TRANSITIONS[currentStatus] ?? [];
  const tags = currentApp.tags ?? [];
  const canScheduleInterview = !["rejected", "withdrawn", "accepted"].includes(
    currentStatus
  );
  const hasCv = Boolean(currentApp.cv_profile);

  const displayName =
    c?.full_name ??
    currentApp.cv_snapshot?.parsed_data?.personal?.full_name ??
    "Ứng viên";
  const displayEmail =
    c?.email || currentApp.cv_snapshot?.parsed_data?.personal?.email;
  const displayPhone =
    c?.phone || currentApp.cv_snapshot?.parsed_data?.personal?.phone;
  const yearsExp = currentApp.cv_profile?.years_of_experience;

  async function handleTransition(next: HrStatus) {
    if (next === "rejected") {
      setRejectDialogOpen(true);
      return;
    }
    try {
      await updateApp.mutateAsync({ id: currentApp.id, status: next });
      toast.success(`Đã chuyển hồ sơ sang "${STATUS_META[next].label}".`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể chuyển trạng thái."
      );
    }
  }

  async function confirmReject() {
    if (!rejectReason.trim()) {
      toast.error("Vui lòng chọn lý do từ chối.");
      return;
    }
    try {
      await updateApp.mutateAsync({
        id: currentApp.id,
        status: "rejected",
        rejection_reason: rejectReason,
        note: rejectNote.trim() || undefined,
      });
      toast.success("Đã từ chối hồ sơ ứng tuyển.");
      setRejectDialogOpen(false);
      setRejectNote("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể từ chối hồ sơ."
      );
    }
  }

  async function handleSetRating(r: number) {
    const nextRating = currentApp.rating === r ? null : r;
    try {
      await updateApp.mutateAsync({ id: currentApp.id, rating: nextRating });
    } catch {
      toast.error("Không thể lưu đánh giá sao.");
    }
  }

  async function handleAddTag(raw: string) {
    const t = raw.trim();
    if (!t || tags.includes(t)) return;
    setTagDraft("");
    try {
      await updateApp.mutateAsync({ id: currentApp.id, tags: [...tags, t] });
    } catch {
      toast.error("Không thể gắn thẻ.");
    }
  }

  async function handleRemoveTag(t: string) {
    try {
      await updateApp.mutateAsync({
        id: currentApp.id,
        tags: tags.filter((x) => x !== t),
      });
    } catch {
      toast.error("Không thể xóa thẻ.");
    }
  }

  const curStep = SHARED_STATUS_META[currentStatus].step;
  const forwardSteps = allowedNext.filter(
    (n) =>
      n !== "rejected" &&
      (curStep < 0 || SHARED_STATUS_META[n].step > curStep)
  );
  const backwardSteps = allowedNext.filter(
    (n) =>
      n !== "rejected" &&
      curStep >= 0 &&
      SHARED_STATUS_META[n].step < curStep
  );
  const canReject = allowedNext.includes("rejected");
  const unusedSuggestedTags = SUGGESTED_TAGS.filter((t) => !tags.includes(t));

  return (
    <div className="space-y-3">
      {/* Header gọn — dồn toàn bộ không gian để nội dung tab Đánh giá AI hiện ngay trên màn hình */}
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <UserAvatar
              src={c?.avatar_url}
              name={displayName}
              className="mt-0.5 size-10 shrink-0 border border-[#DCE7FB]"
              fallbackClassName="text-[14px]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-[18px] leading-tight font-semibold text-[#111827]">
                  {displayName}
                </h2>
                <StatusBadge
                  status={currentApp.status}
                  className="text-[11px] font-medium"
                />
              </div>

              {!hideJobTitle && currentApp.job?.title && (
                <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#306BD9]">
                  {currentApp.job.title}
                </p>
              )}

              {/* Dòng liên hệ + ngày nộp + KN gọn trên 1 hàng */}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-[#64748B]">
                {displayEmail && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3.5 shrink-0 text-[#94A3B8]" />
                    <span className="truncate">{displayEmail}</span>
                  </span>
                )}
                {displayPhone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3.5 shrink-0 text-[#94A3B8]" />
                    {displayPhone}
                  </span>
                )}
                {typeof yearsExp === "number" && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="size-3.5 shrink-0 text-[#94A3B8]" />
                    {yearsExp} năm KN
                  </span>
                )}
                <span
                  className="inline-flex items-center gap-1"
                  title={`Nộp lúc ${formatDateTime(currentApp.applied_at)}`}
                >
                  <Clock className="size-3.5 shrink-0 text-[#94A3B8]" />
                  {formatShortDate(currentApp.applied_at)}
                </span>
              </div>

              {/* Thẻ đã gắn + nút Popover "+ Thẻ" gọn */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-[#EBF2FF] py-0.5 pr-1.5 pl-2.5 text-[11px] font-medium text-[#1D4ED8]"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(t)}
                      aria-label={`Xóa thẻ ${t}`}
                      className="grid size-3.5 place-items-center rounded-full text-[#1D4ED8] hover:bg-[#306BD9]/20"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                ))}

                <Popover open={tagPopoverOpen} onOpenChange={setTagPopoverOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-5.5 items-center gap-1 rounded-full border border-dashed border-[#CBD5E1] bg-white px-2 text-[11px] font-medium text-[#64748B] transition-colors hover:border-[#306BD9] hover:text-[#306BD9]"
                    >
                      <Tag className="size-2.5" />
                      + Thẻ
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    className="w-64 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-[0_14px_34px_rgba(15,23,42,0.12)] ring-0"
                  >
                    <p className="text-[12px] font-semibold text-[#111827]">
                      Gắn thẻ phân loại
                    </p>
                    <div className="flex gap-1.5">
                      <Input
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddTag(tagDraft);
                          }
                        }}
                        placeholder="Nhập tên thẻ..."
                        className="h-8 rounded-lg border-[#D9D9D9] text-[12px] shadow-none"
                      />
                      <Button
                        type="button"
                        size="xs"
                        disabled={!tagDraft.trim()}
                        onClick={() => void handleAddTag(tagDraft)}
                        className="h-8 shrink-0 rounded-lg bg-[#306BD9] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#2458BD]"
                      >
                        Thêm
                      </Button>
                    </div>
                    {unusedSuggestedTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 border-t border-[#F1F5F9] pt-2">
                        {unusedSuggestedTags.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => void handleAddTag(s)}
                            className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#475569] transition-colors hover:border-[#306BD9] hover:bg-[#EBF2FF] hover:text-[#306BD9]"
                          >
                            + {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </div>

          {/* Hành động chính: Xem CV & Hẹn phỏng vấn */}
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!hasCv}
              onClick={() => setCvPreviewOpen(true)}
              title={
                hasCv
                  ? "Xem nhanh CV gốc"
                  : "Hồ sơ không có tệp CV đính kèm"
              }
              className="h-8.5 rounded-full border-[#BFDBFE] bg-[#F5F9FF] px-3.5 text-[12px] font-medium text-[#306BD9] hover:border-[#306BD9] hover:bg-[#EBF2FF] hover:text-[#2458BD]"
            >
              <FileText className="size-3.5" />
              Xem CV
            </Button>
            <Button
              type="button"
              disabled={!canScheduleInterview}
              title={
                !canScheduleInterview
                  ? "Hồ sơ đã kết thúc quy trình, không thể hẹn phỏng vấn"
                  : undefined
              }
              onClick={() => {
                setEditingInterview(null);
                setInterviewDialogOpen(true);
              }}
              className="h-8.5 rounded-full bg-[#6D28D9] px-3.5 text-[12px] font-medium text-white shadow-xs hover:bg-[#5B21B6] disabled:opacity-50"
            >
              <CalendarClock className="size-3.5" />
              Hẹn phỏng vấn
            </Button>
          </div>
        </div>

        {/* Chân Header: Chuyển vòng xét duyệt + Đánh giá sao 1–5 */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F0F2F6] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {allowedNext.length === 0 ? (
              <span className="text-[12px] text-[#94A3B8]">
                Quy trình đã kết thúc ({STATUS_META[currentStatus].label})
              </span>
            ) : (
              <>
                {forwardSteps.map((next) => (
                  <Button
                    key={next}
                    type="button"
                    size="sm"
                    disabled={updateApp.isPending}
                    onClick={() => void handleTransition(next)}
                    className="h-7.5 gap-1 rounded-full bg-[#306BD9] px-3 text-[12px] font-medium text-white shadow-2xs hover:bg-[#2458BD]"
                  >
                    <ArrowRight className="size-3.5" />
                    {STATUS_META[next].label}
                  </Button>
                ))}
                {backwardSteps.map((next) => (
                  <Button
                    key={next}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={updateApp.isPending}
                    onClick={() => void handleTransition(next)}
                    className="h-7.5 gap-1 rounded-full border-[#D9D9D9] bg-white px-2.5 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]"
                  >
                    <Undo2 className="size-3" />
                    {STATUS_META[next].label}
                  </Button>
                ))}
                {canReject && (
                  <Button
                    key="rejected"
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={updateApp.isPending}
                    onClick={() => void handleTransition("rejected")}
                    className="h-7.5 gap-1 rounded-full border-[#FECACA] bg-white px-2.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  >
                    <XCircle className="size-3.5" />
                    Từ chối
                  </Button>
                )}
              </>
            )}

            {currentApp.rejection_reason && currentStatus === "rejected" && (
              <span className="ml-1 text-[11.5px] font-medium text-[#B91C1C]">
                · Lý do: {currentApp.rejection_reason}
              </span>
            )}
          </div>

          <div
            className="inline-flex items-center gap-0.5 rounded-full bg-[#F8FAFC] px-2 py-0.5 ring-1 ring-[#EEF2F7]"
            title="Đánh giá nhanh ứng viên (1 - 5 sao)"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleSetRating(n)}
                aria-label={`Đánh giá ${n} sao`}
                className="grid size-5.5 place-items-center rounded-full transition-transform hover:scale-110"
              >
                <Star
                  className={cn(
                    "size-3.5 transition-colors",
                    n <= (currentApp.rating ?? 0)
                      ? "fill-[#F59E0B] text-[#F59E0B]"
                      : "text-[#CBD5E1] hover:text-[#F59E0B]"
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {/* Thanh 4 Tab gọn — không trùng lặp */}
      <div
        className="flex flex-wrap gap-1 rounded-2xl bg-white p-1 shadow-2xs ring-1 ring-black/[0.04]"
        role="tablist"
      >
        {(
          [
            {
              id: "ai",
              label: "Đánh giá AI",
              icon: Sparkles,
              badge: currentApp.ai_is_stale ? "Tin mới" : undefined,
            },
            {
              id: "cv",
              label: "Hồ sơ CV",
              icon: FileText,
            },
            {
              id: "interviews",
              label: "Phỏng vấn",
              icon: CalendarClock,
              count: currentApp.interviews?.length ?? 0,
            },
            {
              id: "activity",
              label: "Ghi chú & Lịch sử",
              icon: History,
              count: currentApp.notes?.length ?? currentApp.notes_count ?? 0,
            },
          ] as const
        ).map((t) => {
          const active = activeTab === t.id;
          return (
            <Button
              key={t.id}
              type="button"
              role="tab"
              variant={active ? "default" : "ghost"}
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "h-8.5 rounded-xl px-3 text-[12.5px] font-medium",
                active
                  ? "bg-[#306BD9] text-white hover:bg-[#2458BD]"
                  : "text-[#555555] hover:bg-[#F5F7FB] hover:text-[#111827]"
              )}
            >
              <t.icon className="size-3.5" />
              {t.label}
              {"count" in t && t.count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.1 text-[10.5px] font-medium",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#EBF2FF] text-[#306BD9]"
                  )}
                >
                  {t.count}
                </span>
              )}
              {"badge" in t && t.badge && (
                <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.1 text-[10px] font-medium text-white">
                  {t.badge}
                </span>
              )}
            </Button>
          );
        })}
      </div>

      {/* Nội dung Tab */}
      <div role="tabpanel">
        {activeTab === "ai" && <AiTab app={currentApp} />}
        {activeTab === "cv" && (
          <CvProfileTab
            key={`cv-${currentApp.id}`}
            app={currentApp}
            loading={detailQ.isLoading}
          />
        )}
        {activeTab === "interviews" && (
          <InterviewsTab
            app={currentApp}
            canSchedule={canScheduleInterview}
            onScheduleNew={() => {
              setEditingInterview(null);
              setInterviewDialogOpen(true);
            }}
            onEditInterview={(iv) => {
              setEditingInterview(iv);
              setInterviewDialogOpen(true);
            }}
            onOpenScorecard={(iv) => setScorecardInterview(iv)}
          />
        )}
        {activeTab === "activity" && <ActivityNotesTab app={currentApp} />}
      </div>

      {/* Hộp thoại hẹn / đổi lịch phỏng vấn */}
      <InterviewDialog
        key={`iv-${currentApp.id}-${editingInterview?.id ?? "new"}-${
          interviewDialogOpen ? "1" : "0"
        }`}
        open={interviewDialogOpen}
        onOpenChange={setInterviewDialogOpen}
        applicationId={currentApp.id}
        candidateName={c?.full_name}
        jobTitle={currentApp.job?.title}
        existingInterview={editingInterview}
      />

      {/* Hộp thoại ghi phiếu điểm phỏng vấn */}
      <InterviewFeedbackDialog
        key={`sc-${scorecardInterview?.id ?? "none"}`}
        open={!!scorecardInterview}
        onOpenChange={(o) => !o && setScorecardInterview(null)}
        interview={scorecardInterview}
        candidateName={c?.full_name}
      />

      {/* Hộp thoại xem nhanh CV */}
      <CvPreviewDialog
        open={cvPreviewOpen}
        onOpenChange={setCvPreviewOpen}
        application={currentApp}
      />

      {/* Hộp thoại chọn lý do từ chối (Bắt buộc theo QT-05) */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[17px] font-semibold text-[#B91C1C]">
              Xác nhận từ chối hồ sơ ứng tuyển
            </DialogTitle>
            <DialogDescription className="text-[12.5px]">
              Vui lòng chọn lý do từ chối để lưu lịch sử tuyển dụng và thông báo
              lịch sự tới ứng viên <strong>{displayName}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-[12.5px] font-medium text-[#222222]">
                Lý do từ chối *
              </Label>
              <RadioGroup
                value={rejectReason}
                onValueChange={setRejectReason}
                className="gap-1.5"
              >
                {REJECTION_REASONS.map((r, idx) => (
                  <Label
                    key={r}
                    htmlFor={`single-reject-${idx}`}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[12.5px] font-normal transition-colors",
                      rejectReason === r
                        ? "border-[#DC2626] bg-[#FEF2F2] font-medium text-[#B91C1C]"
                        : "border-[#E2E8F0] bg-white text-[#334155]"
                    )}
                  >
                    <RadioGroupItem value={r} id={`single-reject-${idx}`} />
                    {r}
                  </Label>
                ))}
              </RadioGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-[12px] font-medium text-[#475569]">
                Ghi chú thêm (Không bắt buộc)
              </Label>
              <Input
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Ghi chú thêm về lý do từ chối..."
                className="h-9 rounded-lg text-[12.5px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectDialogOpen(false)}
                className="h-9 rounded-full border-[#D9D9D9] px-4 text-[12.5px] font-medium text-[#444444]"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={updateApp.isPending}
                onClick={confirmReject}
                className="h-9 rounded-full bg-[#DC2626] px-5 text-[12.5px] font-medium text-white hover:bg-[#B91C1C]"
              >
                {updateApp.isPending && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                Xác nhận từ chối
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
