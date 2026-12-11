"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Briefcase,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  Search,
  Star,
  UserRound,
  Users,
  Video,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/hr/hr-shell";
import { PaginationBar } from "@/components/shared/pagination-bar";
import {
  InterviewDialog,
  InterviewFeedbackDialog,
} from "@/components/hr/interview-dialog";
import { EmptyState, ErrorState, Panel } from "@/components/hr/ui-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  interviewIcsUrl,
  useInterviews,
  useUpdateInterview,
} from "@/hooks/hr/use-hr-data";
import type { InterviewWithMeta } from "@/lib/hr-types";
import { cn, matchesSearchQuery } from "@/lib/utils";

type FilterKey =
  | "all"
  | "upcoming"
  | "confirmed"
  | "reschedule_requested"
  | "completed"
  | "cancelled";

const FILTER_TABS: { key: FilterKey; label: string; emptyTitle: string }[] = [
  {
    key: "all",
    label: "Tất cả",
    emptyTitle: "Chưa có lịch phỏng vấn nào",
  },
  {
    key: "upcoming",
    label: "Sắp diễn ra",
    emptyTitle: "Chưa có buổi phỏng vấn nào sắp diễn ra",
  },
  {
    key: "confirmed",
    label: "UV đã xác nhận",
    emptyTitle: "Chưa có lịch nào ứng viên đã xác nhận",
  },
  {
    key: "reschedule_requested",
    label: "UV xin đổi lịch",
    emptyTitle: "Không có yêu cầu đổi lịch nào từ ứng viên",
  },
  {
    key: "completed",
    label: "Đã hoàn thành",
    emptyTitle: "Chưa có buổi phỏng vấn nào đã hoàn thành",
  },
  {
    key: "cancelled",
    label: "Đã hủy",
    emptyTitle: "Chưa có lịch phỏng vấn nào bị hủy",
  },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  scheduled: {
    label: "Chờ UV xác nhận",
    cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  },
  confirmed: {
    label: "UV đã xác nhận",
    cls: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  },
  reschedule_requested: {
    label: "UV xin đổi lịch",
    cls: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
  },
  declined: {
    label: "UV từ chối",
    cls: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  },
  completed: {
    label: "Đã hoàn thành",
    cls: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  },
  cancelled: {
    label: "Đã hủy",
    cls: "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]",
  },
  no_show: {
    label: "UV vắng mặt",
    cls: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  },
};

const FEEDBACK_RESULT_META: Record<
  "pass" | "consider" | "fail",
  { label: string; cls: string }
> = {
  pass: { label: "Đạt", cls: "bg-[#DCFCE7] text-[#15803D]" },
  consider: { label: "Cân nhắc", cls: "bg-[#FEF3C7] text-[#B45309]" },
  fail: { label: "Không đạt", cls: "bg-[#FEE2E2] text-[#B91C1C]" },
};

function matchesTab(iv: InterviewWithMeta, tab: FilterKey, nowIso: string) {
  if (tab === "all") return true;
  if (tab === "upcoming") {
    return (
      iv.scheduled_at >= nowIso &&
      iv.status !== "cancelled" &&
      iv.status !== "completed" &&
      iv.candidate_response !== "declined"
    );
  }
  if (tab === "confirmed") {
    return iv.status === "scheduled" && iv.candidate_response === "accepted";
  }
  if (tab === "reschedule_requested") {
    return (
      iv.status === "scheduled" &&
      iv.candidate_response === "reschedule_requested"
    );
  }
  return iv.status === tab;
}

export default function HrInterviewsPage() {
  const interviewsQ = useInterviews();
  const updateInterview = useUpdateInterview();

  const [tab, setTab] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [editingInterview, setEditingInterview] =
    useState<InterviewWithMeta | null>(null);
  const [scorecardInterview, setScorecardInterview] =
    useState<InterviewWithMeta | null>(null);

  const list = useMemo(() => interviewsQ.data ?? [], [interviewsQ.data]);

  const tabCounts = useMemo(() => {
    const nowIso = new Date().toISOString();
    const counts = {} as Record<FilterKey, number>;
    for (const t of FILTER_TABS) {
      counts[t.key] = list.filter((iv) => matchesTab(iv, t.key, nowIso)).length;
    }
    return counts;
  }, [list]);

  const filtered = useMemo(() => {
    const nowIso = new Date().toISOString();
    const q = query.trim();
    return list.filter((iv) => {
      if (!matchesTab(iv, tab, nowIso)) return false;
      if (!q) return true;
      return matchesSearchQuery(
        q,
        iv.candidate_name,
        iv.candidate_email,
        iv.job_title,
        iv.interviewer,
        iv.location
      );
    });
  }, [list, tab, query]);

  const IV_PAGE_SIZE = 10;
  const filterSignature = `${tab}|${query}`;
  const [pageState, setPageState] = useState({ sig: filterSignature, page: 1 });

  // Nhóm các buổi phỏng vấn theo ngày (YYYY-MM-DD)
  const grouped = useMemo(() => {
    const map = new Map<string, InterviewWithMeta[]>();
    for (const iv of filtered) {
      const dateKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(iv.scheduled_at));
      const arr = map.get(dateKey) ?? [];
      arr.push(iv);
      map.set(dateKey, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(grouped.length / IV_PAGE_SIZE));
  const currentPage =
    pageState.sig === filterSignature
      ? Math.min(pageState.page, totalPages)
      : 1;
  const pagedGrouped = useMemo(
    () =>
      grouped.slice(
        (currentPage - 1) * IV_PAGE_SIZE,
        currentPage * IV_PAGE_SIZE
      ),
    [grouped, currentPage]
  );

  const activeTabMeta =
    FILTER_TABS.find((t) => t.key === tab) ?? FILTER_TABS[0];
  const hasSearch = query.trim() !== "";

  async function cancelInterview(iv: InterviewWithMeta) {
    if (!window.confirm("Bạn có chắc chắn muốn hủy buổi phỏng vấn này?"))
      return;
    try {
      await updateInterview.mutateAsync({ id: iv.id, status: "cancelled" });
      toast.success("Đã hủy lịch phỏng vấn.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hủy lịch.");
    }
  }

  return (
    <>
      <PageHeader
        title="Lịch phỏng vấn & Hội đồng đánh giá"
        subtitle="Theo dõi lịch hẹn phỏng vấn ứng viên, phản hồi xác nhận và ghi phiếu điểm sau phỏng vấn."
        actions={
          <Button
            asChild
            className="h-9.5 gap-1.5 rounded-full bg-[#306BD9] px-4 text-[13px] font-semibold text-white shadow-2xs hover:bg-[#2458BD]"
          >
            <Link href="/nha-tuyen-dung/ung-vien">
              <CalendarPlus className="size-4" />
              Chọn ứng viên hẹn PV
            </Link>
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Lọc lịch phỏng vấn"
        >
          {FILTER_TABS.map((t) => {
            const active = tab === t.key;
            const count = tabCounts[t.key] ?? 0;
            return (
              <Button
                key={t.key}
                type="button"
                role="tab"
                variant={active ? "default" : "outline"}
                size="sm"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={cn(
                  "h-8.5 gap-1.5 rounded-full px-3.5 text-[12.5px] transition-colors",
                  active
                    ? "border-transparent bg-[#306BD9] font-semibold text-white shadow-2xs hover:bg-[#2458BD]"
                    : "border-[#E2E8F0] bg-white font-medium text-[#475569] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                )}
              >
                <span>{t.label}</span>
                <span
                  className={cn(
                    "text-[11.5px] tabular-nums",
                    active ? "text-white/80" : "text-[#94A3B8]"
                  )}
                >
                  ({count})
                </span>
              </Button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#94A3B8]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm ứng viên, vị trí, hội đồng..."
            aria-label="Tìm lịch phỏng vấn"
            className="h-9 rounded-full border-[#E2E8F0] bg-white pr-8 pl-9 text-[13px] font-normal"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {interviewsQ.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : interviewsQ.isError ? (
        <Panel>
          <ErrorState
            message={interviewsQ.error.message}
            onRetry={() => interviewsQ.refetch()}
          />
        </Panel>
      ) : grouped.length === 0 ? (
        <Panel>
          <EmptyState
            title={
              hasSearch
                ? "Không tìm thấy lịch phỏng vấn khớp từ khóa"
                : activeTabMeta.emptyTitle
            }
            hint={
              hasSearch
                ? "Thử xóa từ khóa tìm kiếm hoặc chuyển sang mục Tất cả."
                : "Bạn có thể mở hồ sơ bất kỳ ứng viên nào để đặt lịch hẹn phỏng vấn kèm tệp lịch (.ics)."
            }
            action={
              hasSearch ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setTab("all");
                  }}
                  className="h-9.5 rounded-full border-[#CBD5E1] px-5 text-[13px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Xóa từ khóa tìm kiếm
                </Button>
              ) : (
                <Button
                  asChild
                  className="h-9.5 gap-1.5 rounded-full bg-[#306BD9] px-5 text-[13px] font-semibold text-white hover:bg-[#2458BD]"
                >
                  <Link href="/nha-tuyen-dung/ung-vien">
                    <UserRound className="size-4" />
                    Đến danh sách ứng viên
                  </Link>
                </Button>
              )
            }
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          {pagedGrouped.map(([dateKey, items]) => {
            const niceDate = new Date(
              `${dateKey}T00:00:00+07:00`
            ).toLocaleDateString("vi-VN", {
              weekday: "long",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            });
            return (
              <div key={dateKey} className="space-y-2.5">
                <div className="flex items-center gap-2 px-0.5">
                  <CalendarClock className="size-4 text-[#306BD9]" />
                  <h2 className="text-[13.5px] font-semibold text-[#1E293B] capitalize">
                    {niceDate}
                  </h2>
                  <span className="rounded-full bg-[#EBF2FF] px-2 py-0.5 text-[11px] font-medium text-[#306BD9]">
                    {items.length} buổi
                  </span>
                </div>

                <div className="space-y-3">
                  {items.map((iv) => {
                    const stKey =
                      iv.status === "scheduled" &&
                      iv.candidate_response !== "pending"
                        ? iv.candidate_response === "accepted"
                          ? "confirmed"
                          : iv.candidate_response
                        : iv.status;
                    const st = STATUS_BADGE[stKey] ?? STATUS_BADGE.scheduled;
                    const locStr = iv.location ?? "";
                    const timeStr = new Date(
                      iv.scheduled_at
                    ).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    const isFinished =
                      iv.status === "completed" || iv.status === "cancelled";
                    const fbResult = iv.feedback?.result
                      ? FEEDBACK_RESULT_META[iv.feedback.result]
                      : null;

                    return (
                      <Panel
                        key={iv.id}
                        className="p-4 transition-colors hover:border-[#CBD5E1] sm:p-5"
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                          {/* Trái: Giờ + Thông tin chính */}
                          <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:gap-4">
                            <div className="flex w-[74px] shrink-0 flex-col items-center justify-center rounded-xl border border-[#DCE7FB] bg-[#F5F9FF] py-2.5 text-center">
                              <span className="text-[16px] leading-tight font-semibold text-[#1D4ED8] tabular-nums">
                                {timeStr}
                              </span>
                              <span className="mt-0.5 text-[11px] font-normal text-[#64748B]">
                                {iv.duration_min} phút
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              {/* Hàng 1: Tên + Trạng thái + Hình thức */}
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/nha-tuyen-dung/ung-vien?appId=${iv.application_id}`}
                                  className="text-[15.5px] font-semibold text-[#0F172A] transition-colors hover:text-[#306BD9]"
                                >
                                  {iv.candidate_name}
                                </Link>
                                <span
                                  className={cn(
                                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                    st.cls
                                  )}
                                >
                                  {st.label}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                                  {iv.mode === "online" ? (
                                    <Video className="size-3 text-[#306BD9]" />
                                  ) : (
                                    <MapPin className="size-3 text-[#306BD9]" />
                                  )}
                                  {iv.mode === "online"
                                    ? "Trực tuyến"
                                    : "Trực tiếp"}
                                </span>
                              </div>

                              {/* Hàng 2: Vị trí & Hội đồng */}
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#475569]">
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                  <Briefcase className="size-3.5 shrink-0 text-[#94A3B8]" />
                                  <span className="truncate font-medium text-[#334155]">
                                    {iv.job_title}
                                  </span>
                                </span>
                                {iv.interviewer && (
                                  <span className="inline-flex items-center gap-1 text-[12.5px] text-[#64748B]">
                                    <Users className="size-3.5 shrink-0 text-[#94A3B8]" />
                                    {iv.interviewer}
                                  </span>
                                )}
                              </div>

                              {/* Hàng 3: Link phòng họp / Địa điểm */}
                              <div className="flex items-center gap-1.5 text-[12.5px] text-[#64748B]">
                                <span className="shrink-0">
                                  {iv.mode === "online"
                                    ? "Phòng họp:"
                                    : "Địa điểm:"}
                                </span>
                                {locStr.startsWith("http") ? (
                                  <a
                                    href={locStr}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={locStr}
                                    className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-[#306BD9] hover:underline"
                                  >
                                    <span className="truncate">{locStr}</span>
                                    <ExternalLink className="size-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="truncate font-medium text-[#334155]">
                                    {locStr || "—"}
                                  </span>
                                )}
                              </div>

                              {iv.candidate_note && (
                                <p className="mt-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[12px] text-[#0369A1]">
                                  <span className="font-semibold">
                                    Phản hồi ứng viên:
                                  </span>{" "}
                                  {iv.candidate_note}
                                </p>
                              )}

                              {iv.feedback && (
                                <div className="mt-1.5 inline-flex max-w-full flex-wrap items-center gap-2 rounded-lg border border-[#DCFCE7] bg-[#F0FDF4]/80 px-2.5 py-1 text-[12px] text-[#15803D]">
                                  <CheckCircle2 className="size-3.5 shrink-0" />
                                  <span className="font-medium">
                                    Điểm PV: {iv.feedback.overall}/5
                                  </span>
                                  <Star className="size-3.5 shrink-0 fill-[#F59E0B] text-[#F59E0B]" />
                                  {fbResult && (
                                    <span
                                      className={cn(
                                        "rounded-full px-2 py-0.2 text-[10.5px] font-semibold",
                                        fbResult.cls
                                      )}
                                    >
                                      {fbResult.label}
                                    </span>
                                  )}
                                  {iv.feedback.comment && (
                                    <span className="truncate text-[#475569]">
                                      — {iv.feedback.comment}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Phải: Cụm nút thao tác (tách rõ tiện ích phụ vs thao tác chính) */}
                          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3 lg:justify-end lg:border-t-0 lg:pt-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 rounded-full border-[#E2E8F0] bg-white px-3 text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                              >
                                <Link
                                  href={`/nha-tuyen-dung/ung-vien?appId=${iv.application_id}`}
                                >
                                  Hồ sơ UV
                                  <ExternalLink className="size-3 text-[#64748B]" />
                                </Link>
                              </Button>
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 rounded-full border-[#DCE7FB] bg-[#F8FAFF] px-3 text-[12px] font-medium text-[#306BD9] hover:bg-[#EBF2FF] hover:text-[#306BD9]"
                              >
                                <a
                                  href={interviewIcsUrl(iv.id)}
                                  title="Tải tệp lịch (.ics) để thêm vào Google Calendar / Outlook"
                                >
                                  <Download className="size-3" />
                                  Lịch .ics
                                </a>
                              </Button>

                              {!isFinished && (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setEditingInterview(iv)}
                                    className="h-8 rounded-full border-[#E2E8F0] bg-white px-3 text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                                  >
                                    Đổi lịch
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => cancelInterview(iv)}
                                    className="h-8 rounded-full border-[#FECACA] bg-white px-3 text-[12px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                  >
                                    Hủy
                                  </Button>
                                </>
                              )}
                            </div>

                            {iv.status !== "cancelled" && (
                              <Button
                                type="button"
                                variant={iv.feedback ? "outline" : "default"}
                                size="sm"
                                onClick={() => setScorecardInterview(iv)}
                                className={cn(
                                  "h-8 rounded-full px-3.5 text-[12px] font-semibold",
                                  iv.feedback
                                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] hover:text-[#15803D]"
                                    : "bg-[#16A34A] text-white shadow-2xs hover:bg-[#15803D]"
                                )}
                              >
                                {iv.feedback
                                  ? "Sửa phiếu điểm"
                                  : "Ghi phiếu đánh giá"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {totalPages > 1 && (
            <Panel className="px-4 py-3">
              <PaginationBar
                page={currentPage}
                totalPages={totalPages}
                totalItems={grouped.length}
                pageSize={IV_PAGE_SIZE}
                onPageChange={(nextPage) =>
                  setPageState({ sig: filterSignature, page: nextPage })
                }
                itemLabel="ngày phỏng vấn"
              />
            </Panel>
          )}
        </div>
      )}

      {editingInterview && (
        <InterviewDialog
          key={`edit-iv-${editingInterview.id}`}
          open={!!editingInterview}
          onOpenChange={(o) => !o && setEditingInterview(null)}
          applicationId={editingInterview.application_id}
          candidateName={editingInterview.candidate_name}
          jobTitle={editingInterview.job_title}
          existingInterview={editingInterview}
        />
      )}

      <InterviewFeedbackDialog
        key={`sc-cal-${scorecardInterview?.id ?? "none"}`}
        open={!!scorecardInterview}
        onOpenChange={(o) => !o && setScorecardInterview(null)}
        interview={scorecardInterview}
        candidateName={scorecardInterview?.candidate_name}
      />
    </>
  );
}
