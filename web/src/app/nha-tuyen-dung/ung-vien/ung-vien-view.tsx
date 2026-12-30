"use client";

import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Calendar,
  CheckSquare,
  ChevronDown,
  Download,
  EyeOff,
  FileText,
  Kanban,
  LayoutList,
  Loader2,
  Mail,
  Scale,
  Search,
  Sparkles,
  Star,
  UserX,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/hr/hr-shell";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ApplicantDetail } from "@/components/hr/applicant-detail";
import { BulkRejectUnsuitableDialog } from "@/components/hr/bulk-reject-dialog";
import { CompareDialog } from "@/components/hr/compare-dialog";
import { CvPreviewDialog } from "@/components/hr/cv-preview-dialog";
import {
  EmptyState,
  ErrorState,
  Panel,
  StatusBadge,
} from "@/components/hr/ui-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  exportApplicationsUrl,
  useBulkUpdate,
  useHrApplicationsPage,
  useHrJobs,
  type HrApplicationSortBy,
} from "@/hooks/hr/use-hr-data";
import { FIT_META, FIT_ORDER } from "@/lib/ai-thresholds";
import {
  STATUS_FLOW,
  STATUS_META,
  toHrStatus,
  type EnrichedApplication,
  type HrStatus,
} from "@/lib/hr-types";
import {
  DEFAULT_REJECTION_MESSAGE_TEMPLATE,
  REJECTION_REASONS,
  vnToday,
} from "@/lib/recruitment/status";
import { cn } from "@/lib/utils";

const LIST_PAGE_SIZE = 20;
const KANBAN_COL_INITIAL = 15;

const SORT_OPTIONS: { value: HrApplicationSortBy; label: string }[] = [
  { value: "score_desc", label: "Điểm AI: Cao → Thấp" },
  { value: "score_asc", label: "Điểm AI: Thấp → Cao" },
  { value: "newest", label: "Ngày nộp: Mới nhất" },
  { value: "oldest", label: "Ngày nộp: Cũ nhất" },
  { value: "exp_desc", label: "Kinh nghiệm nhiều nhất" },
  { value: "skills_desc", label: "Khớp nhiều kỹ năng nhất" },
  { value: "rating_desc", label: "Số sao đánh giá cao nhất" },
  { value: "name_asc", label: "Tên ứng viên: A → Z" },
];

const VALID_SORT_SET = new Set<string>(SORT_OPTIONS.map((o) => o.value));
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function vnDateOffset(daysAgo: number): string {
  const dt = new Date(Date.now() - daysAgo * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(dt);
}

function vnMonthStart(): string {
  return `${vnToday().slice(0, 7)}-01`;
}

function formatYmdVi(ymd: string): string {
  if (!YMD_RE.test(ymd)) return ymd;
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function formatDateRangeLabel(fromDate: string, toDate: string): string {
  if (!fromDate && !toDate) return "Ngày nộp";
  if (fromDate && toDate) {
    if (fromDate === toDate) return `Ngày nộp: ${formatYmdVi(fromDate)}`;
    const [fy, fm, fd] = fromDate.split("-");
    const [ty, tm, td] = toDate.split("-");
    if (fy === ty) return `Ngày nộp: ${fd}/${fm} – ${td}/${tm}/${ty}`;
    return `Ngày nộp: ${formatYmdVi(fromDate)} – ${formatYmdVi(toDate)}`;
  }
  if (fromDate) return `Từ ${formatYmdVi(fromDate)}`;
  return `Đến ${formatYmdVi(toDate)}`;
}

function AppliedDateFilterPopover({
  fromDate,
  toDate,
  onChange,
}: {
  fromDate: string;
  toDate: string;
  onChange: (nextFrom: string, nextTo: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = Boolean(fromDate || toDate);
  const today = vnToday();
  const presets = [
    { label: "Hôm nay", from: today, to: today },
    { label: "7 ngày qua", from: vnDateOffset(6), to: today },
    { label: "30 ngày qua", from: vnDateOffset(29), to: today },
    { label: "Tháng này", from: vnMonthStart(), to: today },
  ];

  return (
    <div className="inline-flex items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className={cn(
              "h-7 gap-1 px-2.5 text-[11.5px] font-medium",
              active
                ? "rounded-l-full rounded-r-none border-r-0 border-[#306BD9] bg-[#EBF2FF] text-[#306BD9] hover:bg-[#DCE8FF] hover:text-[#2458BD]"
                : "rounded-full border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            )}
          >
            <Calendar className="size-3 shrink-0" />
            <span>{formatDateRangeLabel(fromDate, toDate)}</span>
            <ChevronDown className="size-3 shrink-0 opacity-70" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          className="w-[310px] rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_14px_34px_rgba(15,23,42,0.12)] ring-0"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12.5px] font-semibold text-[#111827]">
              Lọc theo ngày nộp CV
            </p>
            {active && (
              <button
                type="button"
                onClick={() => onChange("", "")}
                className="text-[11.5px] font-medium text-[#306BD9] hover:underline"
              >
                Xóa lọc ngày
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => {
              const isSelected = fromDate === p.from && toDate === p.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    onChange(p.from, p.to);
                    setOpen(false);
                  }}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                    isSelected
                      ? "border-[#306BD9] bg-[#EBF2FF] text-[#306BD9]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:bg-white hover:text-[#111827]"
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-[#F1F5F9] pt-2.5">
            <div className="space-y-1">
              <Label
                htmlFor="filter-from-date"
                className="text-[11px] font-medium text-[#64748B]"
              >
                Từ ngày
              </Label>
              <Input
                id="filter-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next && toDate && next > toDate) {
                    onChange(next, next);
                  } else {
                    onChange(next, toDate);
                  }
                }}
                className="h-8.5 rounded-lg border-[#D9D9D9] bg-white px-2 text-[12px] shadow-none"
              />
            </div>
            <div className="space-y-1">
              <Label
                htmlFor="filter-to-date"
                className="text-[11px] font-medium text-[#64748B]"
              >
                Đến ngày
              </Label>
              <Input
                id="filter-to-date"
                type="date"
                value={toDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next && fromDate && next < fromDate) {
                    onChange(next, next);
                  } else {
                    onChange(fromDate, next);
                  }
                }}
                className="h-8.5 rounded-lg border-[#D9D9D9] bg-white px-2 text-[12px] shadow-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2">
            <span className="text-[11px] text-[#64748B]">
              Chọn cùng 1 ngày để lọc đúng ngày đó.
            </span>
            <Button
              type="button"
              size="xs"
              onClick={() => setOpen(false)}
              className="h-7 rounded-full bg-[#306BD9] px-3 text-[11.5px] font-medium text-white hover:bg-[#2458BD]"
            >
              Xong
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {active && (
        <button
          type="button"
          onClick={() => onChange("", "")}
          aria-label="Xóa lọc ngày nộp"
          className="inline-flex h-7 items-center rounded-r-full border border-[#306BD9] bg-[#EBF2FF] px-1.5 text-[#306BD9] transition-colors hover:bg-[#DCE8FF] hover:text-[#1E40AF]"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

function formatShortAppliedDate(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatFullAppliedDateTime(iso: string) {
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

const filterTrigger =
  "h-9 w-full rounded-[10px] border-[#D9D9D9] bg-white text-[13px] font-medium";

const KANBAN_COLUMNS: HrStatus[] = [
  "pending",
  "reviewing",
  "interviewing",
  "offered",
  "accepted",
  "rejected",
];

function FilterField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11.5px] font-medium text-[#64748B]">{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={filterTrigger}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

const SCORE_PILL_TONE: Record<
  "Good Fit" | "Potential Fit" | "No Fit",
  string
> = {
  "Good Fit": "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  "Potential Fit": "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  "No Fit": "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
};

const FIT_DOT_TONE: Record<
  "Good Fit" | "Potential Fit" | "No Fit",
  { dot: string; text: string }
> = {
  "Good Fit": { dot: "bg-[#16A34A]", text: "text-[#15803D]" },
  "Potential Fit": { dot: "bg-[#D97706]", text: "text-[#B45309]" },
  "No Fit": { dot: "bg-[#DC2626]", text: "text-[#B91C1C]" },
};

const ListRow = memo(function ListRow({
  app,
  rank,
  selected,
  checked,
  hideJobTitle,
  onToggleCheck,
  onSelect,
  onQuickViewCv,
}: {
  app: EnrichedApplication;
  rank: number;
  selected: boolean;
  checked: boolean;
  hideJobTitle: boolean;
  onToggleCheck: (app: EnrichedApplication) => void;
  onSelect: (id: number) => void;
  onQuickViewCv: (app: EnrichedApplication) => void;
}) {
  const ev = app.ai_evaluation;
  const scored = ev && ev.evaluation_status !== "pending_evaluation";
  const matchedCount = ev?.matched_skills.length ?? 0;
  const totalReqSkills = matchedCount + (ev?.missing_skills.length ?? 0);
  const yearsExp = app.cv_profile?.years_of_experience;

  return (
    <div
      className={cn(
        "flex w-full items-start gap-2.5 border-l-[3px] px-3.5 py-3 transition-colors",
        selected
          ? "border-l-[#306BD9] bg-[#F2F7FF]"
          : "border-l-transparent hover:bg-[#FAFBFE]"
      )}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={() => onToggleCheck(app)}
        aria-label={`Chọn ${app.candidate?.full_name ?? "ứng viên"}`}
        className="mt-0.5 shrink-0"
      />
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(app.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(app.id);
          }
        }}
        aria-current={selected}
        className="min-w-0 flex-1 cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-[#306BD9]/40"
      >
        {/* Hàng 1: Thứ hạng + Họ tên đầy đủ + Điểm AI */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 text-[11.5px] font-medium text-[#94A3B8] tabular-nums">
              #{rank}
            </span>
            <p className="truncate text-[13.5px] leading-snug font-semibold text-[#111827]">
              {app.candidate?.full_name ?? "Ứng viên"}
            </p>
            {app.is_new && (
              <span
                className="size-1.5 shrink-0 rounded-full bg-[#EF4444]"
                title="Hồ sơ chưa xem"
              />
            )}
            {app.rating ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-[#D97706]">
                <Star className="size-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                {app.rating}
              </span>
            ) : null}
          </div>

          {scored ? (
            <span
              title={`Điểm phù hợp AI: ${Math.round(ev.match_score)}/100 (${FIT_META[ev.predicted_label].label})`}
              className={cn(
                "inline-flex min-w-[40px] shrink-0 items-center justify-center rounded-lg border px-2 py-0.5 text-[12.5px] leading-tight font-semibold tabular-nums",
                SCORE_PILL_TONE[ev.predicted_label]
              )}
            >
              {Math.round(ev.match_score)}
            </span>
          ) : (
            <span
              title="Đang chờ chấm điểm AI"
              className="inline-flex min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] leading-tight text-[#94A3B8]"
            >
              <Loader2 className="size-3 animate-spin" />
            </span>
          )}
        </div>

        {/* Vị trí tuyển dụng (chỉ hiện khi xem Tất cả vị trí) */}
        {!hideJobTitle && app.job?.title && (
          <p
            className="mt-0.5 truncate text-[11.5px] text-[#475569]"
            title={app.job.title}
          >
            {app.job.title}
          </p>
        )}

        {/* Hàng 2: Thông tin sàng lọc cốt lõi (Kinh nghiệm · Tỷ lệ kỹ năng · Ngày nộp) */}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#64748B]">
          {typeof yearsExp === "number" && (
            <span className="shrink-0">{yearsExp} năm KN</span>
          )}
          {scored && totalReqSkills > 0 && (
            <>
              {typeof yearsExp === "number" && (
                <span className="text-[#CBD5E1]">·</span>
              )}
              <span
                className={cn(
                  "shrink-0 font-medium",
                  matchedCount === totalReqSkills
                    ? "text-[#15803D]"
                    : matchedCount === 0
                      ? "text-[#B91C1C]"
                      : "text-[#475569]"
                )}
              >
                Khớp {matchedCount}/{totalReqSkills} kỹ năng
              </span>
            </>
          )}
          {(typeof yearsExp === "number" || (scored && totalReqSkills > 0)) && (
            <span className="text-[#CBD5E1]">·</span>
          )}
          <span
            className="shrink-0 tabular-nums"
            title={`Nộp hồ sơ lúc ${formatFullAppliedDateTime(app.applied_at)}`}
          >
            {formatShortAppliedDate(app.applied_at)}
          </span>
        </div>

        {/* Hàng 3: Trạng thái vòng tuyển + Mức độ phù hợp + Nút Xem CV góc phải */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <StatusBadge
              status={app.status}
              className="px-2 py-0 text-[10.5px] leading-[19px] font-medium"
            />
            {scored && (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 text-[11px] font-medium",
                  FIT_DOT_TONE[ev.predicted_label].text
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    FIT_DOT_TONE[ev.predicted_label].dot
                  )}
                />
                {FIT_META[ev.predicted_label].label}
              </span>
            )}
          </div>

          {app.cv_profile && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickViewCv(app);
              }}
              title={`Xem nhanh CV: ${app.cv_profile.file_name}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-[#306BD9] transition-colors hover:bg-[#EBF2FF] hover:text-[#1D4ED8]"
            >
              <FileText className="size-3 shrink-0" />
              Xem CV
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

function CandidatesViewContent({
  initialJobId,
  initialAppId,
  initialFit,
  initialStatus,
  initialQuery,
  initialUnviewed,
  initialFromDate,
  initialToDate,
  initialSortBy,
  initialViewMode,
}: {
  initialJobId: string;
  initialAppId: number | null;
  initialFit: string;
  initialStatus: string;
  initialQuery: string;
  initialUnviewed: boolean;
  initialFromDate: string;
  initialToDate: string;
  initialSortBy: HrApplicationSortBy;
  initialViewMode: "list" | "kanban";
}) {
  const jobsQ = useHrJobs();
  const bulkMut = useBulkUpdate();

  const [jobId, setJobId] = useState(initialJobId);
  const [fit, setFit] = useState(initialFit);
  const [status, setStatus] = useState(initialStatus);
  const [unviewedOnly, setUnviewedOnly] = useState(initialUnviewed);
  const [fromDate, setFromDate] = useState(initialFromDate);
  const [toDate, setToDate] = useState(initialToDate);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());
  const [sortBy, setSortBy] = useState<HrApplicationSortBy>(initialSortBy);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"list" | "kanban">(initialViewMode);
  const [kanbanColLimits, setKanbanColLimits] = useState<Record<string, number>>({});
  const [previewApp, setPreviewApp] = useState<EnrichedApplication | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  // Phím tắt "/" để focus nhanh vào ô tìm kiếm ứng viên
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const appsQ = useHrApplicationsPage({
    jobId,
    fit,
    status,
    unviewed: unviewedOnly,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    q: debouncedQuery,
    sortBy,
    page: viewMode === "list" ? page : 1,
    limit: viewMode === "list" ? LIST_PAGE_SIZE : 0,
  });

  const [selectedId, setSelectedId] = useState<number | null>(initialAppId);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [checkedMap, setCheckedMap] = useState<Map<number, EnrichedApplication>>(
    () => new Map()
  );
  const [compareOpen, setCompareOpen] = useState(false);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState<string>(
    REJECTION_REASONS[0]
  );
  const [bulkRejectMessage, setBulkRejectMessage] = useState<string>(
    DEFAULT_REJECTION_MESSAGE_TEMPLATE
  );
  const [bulkRejectSendEmail, setBulkRejectSendEmail] = useState<boolean>(true);
  const [unsuitableRejectOpen, setUnsuitableRejectOpen] = useState(false);

  const selectedJob = useMemo(
    () =>
      jobId === "all"
        ? null
        : (jobsQ.data ?? []).find((j) => String(j.id) === jobId) ?? null,
    [jobId, jobsQ.data]
  );

  // Tách phạm vi vị trí (jobId) khỏi bộ lọc phụ: bấm "Xóa bộ lọc" chỉ xóa điều kiện lọc trong vị trí đang xem,
  // tuyệt đối không tự nhảy sang "Tất cả vị trí" làm lẫn CV của JD khác.
  const hasSubFilters =
    fit !== "all" ||
    status !== "all" ||
    unviewedOnly ||
    fromDate !== "" ||
    toDate !== "" ||
    query.trim() !== "";

  const resetSubFilters = useCallback(() => {
    setFit("all");
    setStatus("all");
    setUnviewedOnly(false);
    setFromDate("");
    setToDate("");
    setQuery("");
    setDebouncedQuery("");
    setPage(1);
  }, []);

  const visible = useMemo(
    () => appsQ.data?.applications ?? [],
    [appsQ.data?.applications]
  );
  const summary = appsQ.data?.summary;
  const totalCount = appsQ.data?.total ?? visible.length;
  const totalPages = appsQ.data?.totalPages ?? 1;
  const currentPage = appsQ.data?.page ?? page;

  const selectedInPage = useMemo(
    () =>
      selectedId !== null
        ? visible.find((a) => a.id === selectedId) ?? null
        : visible[0] ?? null,
    [selectedId, visible]
  );
  const effectiveSelectedId =
    selectedId !== null ? selectedId : visible[0]?.id ?? null;

  const checkedIds = useMemo(() => Array.from(checkedMap.keys()), [checkedMap]);
  const checkedApps = useMemo(
    () => Array.from(checkedMap.values()),
    [checkedMap]
  );

  const allPageChecked =
    visible.length > 0 && visible.every((a) => checkedMap.has(a.id));
  const somePageChecked =
    !allPageChecked && visible.some((a) => checkedMap.has(a.id));

  const toggleSelectAllOnPage = useCallback(() => {
    setCheckedMap((prev) => {
      const next = new Map(prev);
      if (visible.every((a) => next.has(a.id))) {
        for (const a of visible) next.delete(a.id);
      } else {
        for (const a of visible) next.set(a.id, a);
      }
      return next;
    });
  }, [visible]);

  const toggleCheck = useCallback((app: EnrichedApplication) => {
    setCheckedMap((prev) => {
      const next = new Map(prev);
      if (next.has(app.id)) next.delete(app.id);
      else next.set(app.id, app);
      return next;
    });
  }, []);

  const handleSelectRow = useCallback((id: number) => {
    setSelectedId(id);
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      setMobileDetailOpen(true);
    }
  }, []);

  async function runBulkStatus(
    targetStatus: HrStatus,
    rejectionReason?: string,
    opts?: { customMessage?: string; sendEmail?: boolean }
  ) {
    if (checkedIds.length === 0) return;
    if (targetStatus === "rejected" && !rejectionReason) {
      setBulkRejectOpen(true);
      return;
    }
    try {
      const res = await bulkMut.mutateAsync({
        ids: checkedIds,
        status: targetStatus,
        rejection_reason: rejectionReason,
        custom_message: opts?.customMessage,
        send_email: opts?.sendEmail,
      });
      toast.success(res.message);
      setCheckedMap(new Map());
      setBulkRejectOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể cập nhật hàng loạt."
      );
    }
  }

  return (
    <>
      <PageHeader
        title="Quản lý & Xếp hạng Ứng viên"
        subtitle="AI Đúng Việc tự động chấm điểm và xếp hạng mức độ phù hợp từng hồ sơ."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Chuyển chế độ Danh sách / Kanban */}
            <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-black/[0.06]">
              <Button
                type="button"
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                onClick={() => setViewMode("list")}
                className={cn(
                  "h-7.5 rounded-full px-3 text-[12px] font-bold whitespace-nowrap",
                  viewMode === "list"
                    ? "bg-[#306BD9] text-white hover:bg-[#2458BD]"
                    : "text-[#555555] hover:bg-transparent hover:text-[#222222]"
                )}
              >
                <LayoutList className="size-3.5" />
                Chi tiết 360°
              </Button>
              <Button
                type="button"
                variant={viewMode === "kanban" ? "default" : "ghost"}
                size="sm"
                onClick={() => setViewMode("kanban")}
                className={cn(
                  "h-7.5 rounded-full px-3 text-[12px] font-bold whitespace-nowrap",
                  viewMode === "kanban"
                    ? "bg-[#306BD9] text-white hover:bg-[#2458BD]"
                    : "text-[#555555] hover:bg-transparent hover:text-[#222222]"
                )}
              >
                <Kanban className="size-3.5" />
                Bảng Kanban
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setUnsuitableRejectOpen(true)}
              className="h-9 gap-1.5 rounded-full border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[12.5px] font-bold whitespace-nowrap text-[#B91C1C] hover:border-[#DC2626] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
            >
              <UserX className="size-3.5 shrink-0" />
              <span>Từ chối CV chưa phù hợp</span>
              {(summary?.unsuitablePendingCount ?? 0) > 0 && (
                <span className="rounded-full bg-[#DC2626] px-1.5 py-0.2 text-[10.5px] font-bold text-white tabular-nums">
                  {summary!.unsuitablePendingCount}
                </span>
              )}
            </Button>

            <Button
              asChild
              variant="outline"
              className="h-9 rounded-full border-[#D9D9D9] bg-white px-3.5 text-[12.5px] font-medium whitespace-nowrap text-[#334155] hover:bg-[#F8FAFC]"
            >
              <a
                href={exportApplicationsUrl({
                  jobId,
                  fit,
                  status,
                  q: debouncedQuery,
                  unviewed: unviewedOnly,
                  fromDate: fromDate || undefined,
                  toDate: toDate || undefined,
                  sortBy,
                })}
              >
                <Download className="size-3.5 text-[#306BD9]" />
                Xuất CSV
              </a>
            </Button>
          </div>
        }
      />

      {/* Bộ lọc đa chiều */}
      <Panel className="mb-3.5 space-y-2.5 p-3.5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="min-w-0 lg:col-span-2">
            <p className="mb-1 text-[11.5px] font-medium text-[#64748B]">
              Tìm kiếm
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#94A3B8]" />
              <Input
                ref={searchInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tên, email, SĐT, kỹ năng, file CV... (nhấn /)"
                className="h-9 rounded-[10px] border-[#D9D9D9] pr-8 pl-9 text-[13px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setDebouncedQuery("");
                    setPage(1);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute top-1/2 right-2.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#334155]"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <FilterField
            label="Vị trí tuyển dụng"
            value={jobId}
            onChange={(v) => {
              setJobId(v);
              setSelectedId(null);
              setPage(1);
            }}
          >
            <SelectItem value="all">
              Tất cả vị trí ({jobsQ.data?.length ?? 0})
            </SelectItem>
            {(jobsQ.data ?? []).map((j) => (
              <SelectItem key={j.id} value={String(j.id)}>
                {j.title} ({j.applications_count})
              </SelectItem>
            ))}
          </FilterField>

          <FilterField
            label="Độ phù hợp AI"
            value={fit}
            onChange={(v) => {
              setFit(v);
              setPage(1);
            }}
          >
            <SelectItem value="all">Tất cả mức độ</SelectItem>
            {FIT_ORDER.map((f) => (
              <SelectItem key={f} value={f}>
                {FIT_META[f].label}
              </SelectItem>
            ))}
            <SelectItem value="pending_evaluation">Chờ chấm điểm AI</SelectItem>
          </FilterField>

          <FilterField
            label="Trạng thái"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectItem value="all">Tất cả trạng thái</SelectItem>
            {STATUS_FLOW.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_META[s].label}
              </SelectItem>
            ))}
          </FilterField>
        </div>

        {/* Chip lọc nhanh 1-click */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11.5px] font-medium text-[#64748B]">
            Lọc nhanh:
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setUnviewedOnly((prev) => !prev);
              setPage(1);
            }}
            className={cn(
              "h-7 gap-1 rounded-full px-2.5 text-[11.5px] font-medium",
              unviewedOnly
                ? "border-[#306BD9] bg-[#EBF2FF] text-[#306BD9] hover:bg-[#DCE8FF]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            )}
          >
            <EyeOff className="size-3" />
            Chưa xem
            {summary && (
              <span className="opacity-75">({summary.unviewedCount})</span>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setFit((prev) => (prev === "Good Fit" ? "all" : "Good Fit"));
              setPage(1);
            }}
            className={cn(
              "h-7 gap-1 rounded-full px-2.5 text-[11.5px] font-medium",
              fit === "Good Fit"
                ? "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            )}
          >
            Rất phù hợp
            {summary && (
              <span className="opacity-75">({summary.goodFitCount})</span>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setFit((prev) => (prev === "No Fit" ? "all" : "No Fit"));
              setPage(1);
            }}
            className={cn(
              "h-7 gap-1 rounded-full px-2.5 text-[11.5px] font-medium",
              fit === "No Fit"
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            )}
          >
            Chưa phù hợp
            {summary && (
              <span className="opacity-75">({summary.noFitCount})</span>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setStatus((prev) => (prev === "pending" ? "all" : "pending"));
              setPage(1);
            }}
            className={cn(
              "h-7 gap-1 rounded-full px-2.5 text-[11.5px] font-medium",
              status === "pending"
                ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            )}
          >
            Mới nộp
            {summary && (
              <span className="opacity-75">({summary.pendingCount})</span>
            )}
          </Button>
          <AppliedDateFilterPopover
            fromDate={fromDate}
            toDate={toDate}
            onChange={(nextFrom, nextTo) => {
              setFromDate(nextFrom);
              setToDate(nextTo);
              setPage(1);
            }}
          />
        </div>

        {/* Thanh thao tác hàng loạt & So sánh ứng viên */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F2F6] pt-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#64748B]">
              <span>
                Hiển thị{" "}
                <strong>
                  {viewMode === "list" && totalCount > LIST_PAGE_SIZE
                    ? `${(currentPage - 1) * LIST_PAGE_SIZE + (visible.length ? 1 : 0)}–${(currentPage - 1) * LIST_PAGE_SIZE + visible.length} / ${totalCount}`
                    : totalCount}
                </strong>{" "}
                hồ sơ
              </span>
              {appsQ.isFetching && !appsQ.isLoading && (
                <Loader2 className="size-3.5 animate-spin text-[#306BD9]" />
              )}
            </span>
            {hasSubFilters && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={resetSubFilters}
                className="h-6.5 gap-1 rounded-full border-[#E2E8F0] px-2.5 text-[11px] font-medium text-[#475569] hover:bg-[#F8FAFC]"
              >
                <X className="size-3" />
                Xóa bộ lọc
              </Button>
            )}
            {checkedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-full bg-[#EBF2FF] px-3 py-1">
                <CheckSquare className="size-3.5 text-[#306BD9]" />
                <span className="font-bold text-[#1E3A8A]">
                  Đã chọn {checkedIds.length}
                </span>
                {checkedIds.length >= 2 && checkedIds.length <= 3 && (
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => setCompareOpen(true)}
                    className="h-6.5 rounded-full bg-[#306BD9] px-2.5 text-[11px] font-bold text-white hover:bg-[#2458BD]"
                  >
                    <Scale className="size-3" />
                    So sánh {checkedIds.length} ứng viên
                  </Button>
                )}
                {checkedIds.length > 3 && (
                  <span className="text-[11px] font-medium text-[#64748B]">
                    (Chọn 2–3 hồ sơ để so sánh)
                  </span>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={bulkMut.isPending}
                  onClick={() => void runBulkStatus("reviewing")}
                  className="h-6.5 rounded-full border-0 bg-white px-2.5 text-[11px] font-bold text-[#0369A1] hover:bg-[#F0F9FF] hover:text-[#0369A1]"
                >
                  &rarr; Đang xem xét
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={bulkMut.isPending}
                  onClick={() => void runBulkStatus("interviewing")}
                  className="h-6.5 rounded-full border-0 bg-white px-2.5 text-[11px] font-bold text-[#6D28D9] hover:bg-[#F5F3FF] hover:text-[#6D28D9]"
                >
                  &rarr; Phỏng vấn
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={bulkMut.isPending}
                  onClick={() => void runBulkStatus("rejected")}
                  className="h-6.5 rounded-full border-0 bg-white px-2.5 text-[11px] font-bold text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                >
                  &rarr; Từ chối
                </Button>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setCheckedMap(new Map())}
                  className="h-auto p-0 text-[11px] text-[#64748B] underline"
                >
                  Bỏ chọn
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#64748B]">
              <ArrowUpDown className="size-3.5" />
              Sắp xếp:
            </span>
            <Select
              value={sortBy}
              onValueChange={(v) => {
                setSortBy(v as HrApplicationSortBy);
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label="Chọn tiêu chí sắp xếp hồ sơ"
                className="h-8 w-[205px] rounded-full border-[#D9D9D9] bg-white px-3 text-[12px] font-medium text-[#334155]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Panel>

      {appsQ.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <Skeleton className="h-[520px] rounded-2xl" />
          <Skeleton className="h-[520px] rounded-2xl" />
        </div>
      ) : appsQ.isError ? (
        <Panel>
          <ErrorState
            message={appsQ.error.message}
            onRetry={() => appsQ.refetch()}
          />
        </Panel>
      ) : visible.length === 0 ? (
        <Panel>
          {(() => {
            const totalInScope = summary?.totalInScope ?? 0;
            const jobHasNoApps = jobId !== "all" && totalInScope === 0;
            if (jobHasNoApps) {
              return (
                <EmptyState
                  title="Vị trí này chưa có ứng viên nào nộp hồ sơ"
                  hint={
                    selectedJob
                      ? `Khi ứng viên nộp CV vào vị trí "${selectedJob.title}", AI sẽ tự động phân tích và xếp hạng tại đây.`
                      : "Khi ứng viên nộp CV vào vị trí này, AI sẽ tự động phân tích và xếp hạng tại đây."
                  }
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setJobId("all");
                        setSelectedId(null);
                        setPage(1);
                      }}
                      className="h-9 gap-1.5 rounded-full border-[#CBD5E1] px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      Xem tất cả vị trí
                    </Button>
                  }
                />
              );
            }
            return (
              <EmptyState
                title={
                  !hasSubFilters
                    ? "Chưa có ứng viên nào nộp hồ sơ"
                    : "Không có hồ sơ khớp bộ lọc"
                }
                hint={
                  !hasSubFilters
                    ? "Khi ứng viên nộp CV, AI sẽ phân tích và xếp hạng tại đây."
                    : "Hãy thử bỏ bớt điều kiện lọc hoặc từ khóa tìm kiếm."
                }
                action={
                  hasSubFilters ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetSubFilters}
                      className="h-9 gap-1.5 rounded-full border-[#CBD5E1] px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      <X className="size-4" />
                      Xóa bộ lọc đang chọn
                    </Button>
                  ) : undefined
                }
              />
            );
          })()}
        </Panel>
      ) : viewMode === "kanban" ? (
        /* CHẾ ĐỘ BẢNG KANBAN */
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colMeta = STATUS_META[colStatus];
            const items = visible.filter(
              (a) => toHrStatus(a.status) === colStatus
            );
            const colCap = kanbanColLimits[colStatus] ?? KANBAN_COL_INITIAL;
            const visibleItems = items.slice(0, colCap);
            return (
              <div
                key={colStatus}
                className="flex w-[275px] shrink-0 flex-col rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2.5 rounded-full", colMeta.dot)} />
                    <h3 className="text-[13px] font-bold text-[#222222]">
                      {colMeta.label}
                    </h3>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#475569] shadow-2xs">
                    {items.length}
                  </span>
                </div>

                <div className="max-h-[65vh] space-y-2.5 overflow-y-auto pr-0.5">
                  {items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] py-8 text-center text-[11.5px] text-[#94A3B8]">
                      Trống
                    </div>
                  ) : (
                    <>
                      {visibleItems.map((app) => {
                        const ev = app.ai_evaluation;
                        return (
                          <div
                            key={app.id}
                            onClick={() => {
                              setViewMode("list");
                              handleSelectRow(app.id);
                            }}
                            className="cursor-pointer rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#306BD9] hover:shadow-md"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <UserAvatar
                                  src={app.candidate?.avatar_url}
                                  name={app.candidate?.full_name}
                                  className="size-7"
                                  fallbackClassName="text-[10.5px]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-bold text-[#111111]">
                                    {app.candidate?.full_name ?? "Ứng viên"}
                                  </p>
                                  <p className="truncate text-[11px] text-[#64748B]">
                                    {app.job?.title}
                                  </p>
                                </div>
                              </div>
                              {ev && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded-lg bg-[#F8FAFC] px-2 py-0.5 text-[12px] font-bold tabular-nums"
                                  style={{
                                    color: FIT_META[ev.predicted_label].color,
                                  }}
                                >
                                  <Sparkles className="size-3" />
                                  {Math.round(ev.match_score)}
                                </span>
                              )}
                            </div>

                            {ev && ev.matched_skills.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {ev.matched_skills.slice(0, 3).map((sk) => (
                                  <span
                                    key={sk}
                                    className="rounded bg-[#F0FDF4] px-1.5 py-0.2 text-[10px] font-semibold text-[#15803D]"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="mt-2.5 flex items-center justify-between gap-2 text-[10.5px] text-[#94A3B8]">
                              <span>
                                {new Date(app.applied_at).toLocaleDateString(
                                  "vi-VN"
                                )}
                              </span>
                              <div className="flex items-center gap-2">
                                {app.cv_profile && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPreviewApp(app);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#DCE7FB] bg-[#F5F9FF] px-2 py-0.5 text-[10.5px] font-medium text-[#306BD9] transition-colors hover:border-[#306BD9] hover:bg-[#EBF2FF]"
                                  >
                                    <FileText className="size-2.5" />
                                    Xem CV
                                  </button>
                                )}
                                <span className="font-medium text-[#306BD9]">
                                  Chi tiết &rarr;
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {items.length > visibleItems.length && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            setKanbanColLimits((prev) => ({
                              ...prev,
                              [colStatus]: colCap + 20,
                            }))
                          }
                          className="h-8 w-full rounded-xl border-[#CBD5E1] bg-white text-[11.5px] font-bold text-[#306BD9] hover:bg-[#EBF2FF]"
                        >
                          Xem thêm ({items.length - visibleItems.length} hồ sơ)
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* CHẾ ĐỘ DANH SÁCH + CHI TIẾT 360° */
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[390px_minmax(0,1fr)]">
          <Panel className="overflow-hidden lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2 border-b border-[#F0F2F6] px-3 py-2.5">
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={
                    allPageChecked
                      ? true
                      : somePageChecked
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={toggleSelectAllOnPage}
                  aria-label="Chọn tất cả hồ sơ trên trang này"
                />
                <h2 className="text-[13px] font-semibold text-[#111827]">
                  Xếp hạng ứng viên ({totalCount})
                </h2>
              </label>
              {checkedIds.length === 1 && (
                <span className="text-[11px] text-[#306BD9]">
                  Chọn thêm 1 để so sánh
                </span>
              )}
            </div>
            <div
              ref={listScrollRef}
              className="max-h-[64vh] divide-y divide-[#F0F2F6] overflow-y-auto lg:max-h-[calc(100vh-12.5rem)]"
            >
              {visible.map((a, i) => (
                <ListRow
                  key={a.id}
                  app={a}
                  rank={(currentPage - 1) * LIST_PAGE_SIZE + i + 1}
                  selected={effectiveSelectedId === a.id}
                  checked={checkedMap.has(a.id)}
                  hideJobTitle={jobId !== "all"}
                  onToggleCheck={toggleCheck}
                  onSelect={handleSelectRow}
                  onQuickViewCv={setPreviewApp}
                />
              ))}
            </div>
            <div className="border-t border-[#F0F2F6] bg-[#FAFBFE] px-3 py-2.5">
              <PaginationBar
                page={currentPage}
                totalPages={totalPages}
                totalItems={totalCount}
                pageSize={LIST_PAGE_SIZE}
                onPageChange={(nextPage) => {
                  setPage(nextPage);
                  listScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                }}
                itemLabel="hồ sơ"
                stacked
              />
            </div>
          </Panel>

          <div className="hidden min-w-0 lg:block">
            {effectiveSelectedId && (
              <ApplicantDetail
                key={effectiveSelectedId}
                appId={effectiveSelectedId}
                app={selectedInPage}
                hideJobTitle={jobId !== "all"}
              />
            )}
          </div>
        </div>
      )}

      {/* Drawer xem Chi tiết 360° cho màn hình nhỏ (< 1024px) */}
      <Sheet open={mobileDetailOpen} onOpenChange={setMobileDetailOpen}>
        <SheetContent
          side="right"
          className="w-full max-w-full overflow-y-auto bg-[#F4F6FA] p-4 sm:max-w-xl lg:hidden"
        >
          <SheetHeader className="mb-3 p-0 pr-8 text-left">
            <SheetTitle className="text-[16px] font-semibold">
              Hồ sơ chi tiết ứng viên
            </SheetTitle>
          </SheetHeader>
          {effectiveSelectedId && mobileDetailOpen && (
            <ApplicantDetail
              key={effectiveSelectedId}
              appId={effectiveSelectedId}
              app={selectedInPage}
              hideJobTitle={jobId !== "all"}
            />
          )}
        </SheetContent>
      </Sheet>

      <CvPreviewDialog
        open={!!previewApp}
        onOpenChange={(o) => !o && setPreviewApp(null)}
        application={previewApp}
        onOpenFullDetail={(id) => {
          setViewMode("list");
          handleSelectRow(id);
        }}
      />

      <CompareDialog
        open={compareOpen}
        onOpenChange={setCompareOpen}
        applications={checkedApps}
        onSelectCandidate={(id) => {
          setSelectedId(id);
          setViewMode("list");
        }}
      />

      <Dialog open={bulkRejectOpen} onOpenChange={setBulkRejectOpen}>
        <DialogContent className="flex max-h-[88vh] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-lg">
          <div className="shrink-0 border-b border-[#F1F5F9] bg-[#FEF2F2]/70 px-6 py-4 pr-12">
            <DialogHeader className="text-left">
              <DialogTitle className="text-[17px] font-bold text-[#B91C1C]">
                Từ chối hàng loạt ({checkedIds.length} hồ sơ)
              </DialogTitle>
              <DialogDescription className="mt-1 text-[12.5px]">
                Chọn lý do từ chối chung và lời nhắn lịch sự để cập nhật trạng
                thái và gửi thông báo tới các ứng viên đã chọn.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-6 py-4">
            <RadioGroup
              value={bulkRejectReason}
              onValueChange={setBulkRejectReason}
              className="gap-1.5"
            >
              {REJECTION_REASONS.map((r, idx) => (
                <Label
                  key={r}
                  htmlFor={`bulk-reject-${idx}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[12.5px] font-medium transition-colors",
                    bulkRejectReason === r
                      ? "border-[#DC2626] bg-[#FEF2F2] font-bold text-[#B91C1C]"
                      : "border-[#E2E8F0] bg-white text-[#334155]"
                  )}
                >
                  <RadioGroupItem value={r} id={`bulk-reject-${idx}`} />
                  {r}
                </Label>
              ))}
            </RadioGroup>

            <div className="space-y-1">
              <Label className="text-[12px] font-bold text-[#334155]">
                Lời nhắn lịch sự gửi ứng viên
              </Label>
              <Textarea
                rows={3}
                value={bulkRejectMessage}
                onChange={(e) => setBulkRejectMessage(e.target.value)}
                className="rounded-xl text-[12.5px] leading-relaxed"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] font-medium text-[#334155]">
              <Checkbox
                checked={bulkRejectSendEmail}
                onCheckedChange={(c) => setBulkRejectSendEmail(Boolean(c))}
              />
              <Mail className="size-3.5 shrink-0 text-[#306BD9]" />
              <span>
                Gửi kèm Email từ chối qua SMTP (tự động bỏ qua hồ sơ mẫu)
              </span>
            </label>
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-[#E2E8F0] bg-[#FAFBFE] px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkRejectOpen(false)}
              className="h-9 rounded-full border-[#D9D9D9] bg-white px-4 text-[12.5px] font-bold text-[#444444]"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={bulkMut.isPending}
              onClick={() =>
                void runBulkStatus("rejected", bulkRejectReason, {
                  customMessage: bulkRejectMessage.trim() || undefined,
                  sendEmail: bulkRejectSendEmail,
                })
              }
              className="h-9 rounded-full bg-[#DC2626] px-5 text-[12.5px] font-bold text-white hover:bg-[#B91C1C]"
            >
              {bulkMut.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Xác nhận từ chối
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <BulkRejectUnsuitableDialog
        key={unsuitableRejectOpen ? `unsuitable-${jobId}` : "unsuitable-closed"}
        open={unsuitableRejectOpen}
        onOpenChange={setUnsuitableRejectOpen}
        jobs={jobsQ.data ?? []}
        initialJobId={jobId}
        onCompleted={() => setCheckedMap(new Map())}
      />
    </>
  );
}

function CandidatesView() {
  const params = useSearchParams();
  const initialJobId = params.get("jobId") ?? "all";
  const appIdRaw = params.get("appId");
  const initialAppId = appIdRaw ? Number(appIdRaw) : null;
  const initialFit = params.get("fit") ?? "all";
  const initialStatus = params.get("status") ?? "all";
  const initialQuery = params.get("q") ?? "";
  const initialUnviewed = params.get("unviewed") === "1";
  const fromRaw = params.get("fromDate") ?? "";
  const toRaw = params.get("toDate") ?? "";
  const initialFromDate = YMD_RE.test(fromRaw) ? fromRaw : "";
  const initialToDate = YMD_RE.test(toRaw) ? toRaw : "";
  const sortParam = params.get("sortBy") ?? "score_desc";
  const initialSortBy: HrApplicationSortBy = VALID_SORT_SET.has(sortParam)
    ? (sortParam as HrApplicationSortBy)
    : "score_desc";
  const initialViewMode: "list" | "kanban" =
    params.get("view") === "kanban" ? "kanban" : "list";

  return (
    <CandidatesViewContent
      key={`${initialJobId}-${initialAppId ?? ""}-${initialFit}-${initialStatus}-${initialQuery}-${initialUnviewed ? "1" : "0"}-${initialFromDate}-${initialToDate}-${initialSortBy}-${initialViewMode}`}
      initialJobId={initialJobId}
      initialAppId={initialAppId}
      initialFit={initialFit}
      initialStatus={initialStatus}
      initialQuery={initialQuery}
      initialUnviewed={initialUnviewed}
      initialFromDate={initialFromDate}
      initialToDate={initialToDate}
      initialSortBy={initialSortBy}
      initialViewMode={initialViewMode}
    />
  );
}

export default function HrCandidatesPage() {
  return (
    <Suspense fallback={null}>
      <CandidatesView />
    </Suspense>
  );
}
