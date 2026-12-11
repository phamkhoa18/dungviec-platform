"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Mail,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  UserX,
} from "lucide-react";
import { FitBadge, StatusBadge } from "@/components/hr/ui-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  useBulkRejectPreview,
  useBulkRejectUnsuitable,
} from "@/hooks/hr/use-hr-data";
import { FIT_META, POTENTIAL_THRESHOLD } from "@/lib/ai-thresholds";
import type { HrJob } from "@/lib/hr-types";
import {
  DEFAULT_REJECTION_MESSAGE_TEMPLATE,
  REJECTION_REASONS,
} from "@/lib/recruitment/status";
import { cn, matchesSearchQuery } from "@/lib/utils";

const SCORE_PRESETS = [30, 40, 50, 60] as const;

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function BulkRejectUnsuitableDialog({
  open,
  onOpenChange,
  jobs,
  initialJobId,
  onCompleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobs: HrJob[];
  initialJobId: string;
  onCompleted?: () => void;
}) {
  const [jobId, setJobId] = useState(initialJobId);
  const [fitMode, setFitMode] = useState<"no_fit" | "below_score">("no_fit");
  const [maxScore, setMaxScore] = useState<number>(POTENTIAL_THRESHOLD);
  const [includeReviewing, setIncludeReviewing] = useState(true);
  const [excludedIds, setExcludedIds] = useState<Set<number>>(() => new Set());
  const [previewSearch, setPreviewSearch] = useState("");
  const [reason, setReason] = useState<string>(REJECTION_REASONS[0]);
  const [customMessage, setCustomMessage] = useState<string>(
    DEFAULT_REJECTION_MESSAGE_TEMPLATE
  );
  const [sendEmail, setSendEmail] = useState(true);

  const allowedStatuses = useMemo<("pending" | "reviewing")[]>(
    () => (includeReviewing ? ["pending", "reviewing"] : ["pending"]),
    [includeReviewing]
  );

  const safeThreshold = Math.min(99, Math.max(1, Math.round(maxScore || POTENTIAL_THRESHOLD)));

  const previewQ = useBulkRejectPreview(
    {
      jobId,
      fitMode,
      maxScore: safeThreshold,
      allowedStatuses,
    },
    open
  );
  const rejectMut = useBulkRejectUnsuitable();

  const items = useMemo(() => previewQ.data?.items ?? [], [previewQ.data?.items]);
  const smtpConfigured = previewQ.data?.smtp_configured ?? false;

  const filteredItems = useMemo(() => {
    const q = previewSearch.trim();
    if (!q) return items;
    return items.filter((it) =>
      matchesSearchQuery(q, it.candidate_name, it.candidate_email, it.job_title)
    );
  }, [items, previewSearch]);

  const selectedItems = useMemo(
    () => items.filter((it) => !excludedIds.has(it.id)),
    [items, excludedIds]
  );

  const selectedRealEmails = useMemo(
    () => selectedItems.filter((it) => !it.is_demo_email).length,
    [selectedItems]
  );
  const selectedDemoEmails = selectedItems.length - selectedRealEmails;

  function toggleItem(id: number) {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllItems() {
    setExcludedIds(new Set());
  }

  function deselectAllItems() {
    setExcludedIds(new Set(items.map((it) => it.id)));
  }

  function resetCriteriaExclusions() {
    setExcludedIds(new Set());
  }

  async function handleConfirm() {
    if (selectedItems.length === 0) return;
    try {
      const res = await rejectMut.mutateAsync({
        jobId,
        fitMode,
        maxScore: safeThreshold,
        allowedStatuses,
        excludeIds: Array.from(excludedIds),
        rejection_reason: reason,
        custom_message: customMessage.trim() || undefined,
        send_email: smtpConfigured && sendEmail,
      });
      toast.success(res.message);
      onOpenChange(false);
      onCompleted?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể gửi từ chối hàng loạt lúc này."
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-[680px]">
        <div className="shrink-0 border-b border-[#F1F5F9] bg-[#FEF2F2]/70 px-6 py-4 pr-12">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-[17px] font-bold text-[#B91C1C]">
              <UserX className="size-5 shrink-0" />
              Gửi từ chối CV chưa phù hợp hàng loạt
            </DialogTitle>
            <DialogDescription className="mt-1 text-[12.5px] leading-relaxed text-[#64748B]">
              Lọc tự động các hồ sơ có điểm AI thấp đang chờ xét duyệt, xem trước
              danh sách và gửi thông báo từ chối lịch sự tới ứng viên.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-6 py-4">
          {/* Bước 1: Tiêu chí lọc */}
          <div className="min-w-0 space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <Label className="mb-1 block text-[11.5px] font-bold text-[#475569]">
                  Phạm vi vị trí tuyển dụng
                </Label>
                <Select
                  value={jobId}
                  onValueChange={(v) => {
                    setJobId(v);
                    resetCriteriaExclusions();
                  }}
                >
                  <SelectTrigger className="h-9 w-full min-w-0 rounded-[10px] border-[#D9D9D9] bg-white text-[12.5px] font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      Tất cả vị trí ({jobs.length})
                    </SelectItem>
                    {jobs.map((j) => (
                      <SelectItem key={j.id} value={String(j.id)}>
                        {j.title} ({j.applications_count})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0">
                <Label className="mb-1 block text-[11.5px] font-bold text-[#475569]">
                  Tiêu chí phân loại AI
                </Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    variant={fitMode === "no_fit" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setFitMode("no_fit");
                      resetCriteriaExclusions();
                    }}
                    className={cn(
                      "h-9 min-w-0 rounded-[10px] px-2 text-[11.5px] font-bold whitespace-nowrap",
                      fitMode === "no_fit"
                        ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                        : "border-[#D9D9D9] bg-white text-[#475569] hover:bg-[#F1F5F9]"
                    )}
                  >
                    Chưa phù hợp
                  </Button>
                  <Button
                    type="button"
                    variant={fitMode === "below_score" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setFitMode("below_score");
                      resetCriteriaExclusions();
                    }}
                    className={cn(
                      "h-9 min-w-0 rounded-[10px] px-2 text-[11.5px] font-bold whitespace-nowrap",
                      fitMode === "below_score"
                        ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                        : "border-[#D9D9D9] bg-white text-[#475569] hover:bg-[#F1F5F9]"
                    )}
                  >
                    Tùy chọn điểm AI
                  </Button>
                </div>
              </div>
            </div>

            {fitMode === "below_score" && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2.5">
                <span className="text-[12px] font-bold text-[#475569]">
                  Từ chối hồ sơ có điểm AI dưới:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SCORE_PRESETS.map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={safeThreshold === preset ? "default" : "outline"}
                      size="xs"
                      onClick={() => {
                        setMaxScore(preset);
                        resetCriteriaExclusions();
                      }}
                      className={cn(
                        "h-7 rounded-full px-2.5 text-[11.5px] font-bold",
                        safeThreshold === preset
                          ? "bg-[#306BD9] text-white hover:bg-[#2458BD]"
                          : "border-[#CBD5E1] bg-white text-[#334155]"
                      )}
                    >
                      &lt; {preset} điểm
                    </Button>
                  ))}
                  <div className="inline-flex items-center gap-1">
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      value={maxScore}
                      onChange={(e) => {
                        setMaxScore(Number(e.target.value));
                        resetCriteriaExclusions();
                      }}
                      className="h-7 w-16 rounded-lg border-[#CBD5E1] bg-white px-2 text-center text-[12px] font-bold"
                      aria-label="Ngưỡng điểm AI tối đa"
                    />
                    <span className="text-[11.5px] text-[#64748B]">điểm</span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-[12px]">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-[#334155]">
                <Checkbox
                  checked={includeReviewing}
                  onCheckedChange={(checked) => {
                    setIncludeReviewing(Boolean(checked));
                    resetCriteriaExclusions();
                  }}
                />
                <span>
                  Áp dụng cho cả hồ sơ <strong>Mới nộp</strong> và{" "}
                  <strong>Đang xem xét</strong>
                </span>
              </label>

              <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#15803D]">
                <ShieldCheck className="size-3.5" />
                Tự bảo vệ vòng PV / Trúng tuyển
              </span>
            </div>

            {previewQ.data &&
              (previewQ.data.protected_count > 0 ||
                previewQ.data.already_rejected_count > 0) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#FFFBEB] px-3 py-1.5 text-[11.5px] text-[#92400E] ring-1 ring-[#FDE68A]">
                  <AlertTriangle className="size-3.5 shrink-0 text-[#D97706]" />
                  {previewQ.data.protected_count > 0 && (
                    <span>
                      Đã bảo vệ{" "}
                      <strong>{previewQ.data.protected_count} hồ sơ</strong> đang ở
                      vòng Phỏng vấn / Đề nghị / Trúng tuyển.
                    </span>
                  )}
                  {previewQ.data.already_rejected_count > 0 && (
                    <span>
                      Bỏ qua{" "}
                      <strong>{previewQ.data.already_rejected_count} hồ sơ</strong>{" "}
                      đã từ chối hoặc rút đơn trước đó.
                    </span>
                  )}
                </div>
              )}
          </div>

          {/* Bước 2: Danh sách xem trước */}
          <div className="min-w-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] bg-[#FAFBFE] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#1E293B]">
                <span>
                  Danh sách xem trước:{" "}
                  <span className="text-[#DC2626] tabular-nums">
                    {selectedItems.length}
                  </span>
                  /{items.length} hồ sơ
                </span>
                {previewQ.isFetching && (
                  <Loader2 className="size-3.5 animate-spin text-[#306BD9]" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {items.length > 5 && (
                  <div className="relative w-40">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#94A3B8]" />
                    <Input
                      value={previewSearch}
                      onChange={(e) => setPreviewSearch(e.target.value)}
                      placeholder="Lọc ứng viên..."
                      className="h-7 rounded-full border-[#D9D9D9] bg-white pl-7.5 text-[11.5px]"
                    />
                  </div>
                )}
                {items.length > 0 && (
                  <div className="flex shrink-0 items-center gap-1.5 text-[11.5px]">
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={selectAllItems}
                      className="h-auto p-0 font-bold text-[#306BD9]"
                    >
                      Chọn hết
                    </Button>
                    <span className="text-[#CBD5E1]">·</span>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={deselectAllItems}
                      className="h-auto p-0 font-semibold text-[#64748B]"
                    >
                      Bỏ chọn
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {previewQ.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-[#64748B]">
                <Loader2 className="size-4 animate-spin text-[#306BD9]" />
                Đang quét danh sách CV chưa phù hợp...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 py-7 text-center">
                <CheckCircle2 className="size-7 text-[#16A34A]" />
                <p className="text-[13px] font-bold text-[#1E293B]">
                  Không có CV chưa phù hợp nào đang chờ xử lý
                </p>
                <p className="max-w-sm text-[11.5px] text-[#64748B]">
                  Mọi hồ sơ chưa phù hợp trong phạm vi đã được xử lý hoặc bạn có
                  thể thử chọn ngưỡng điểm AI cao hơn.
                </p>
              </div>
            ) : (
              <div className="max-h-48 divide-y divide-[#F1F5F9] overflow-x-hidden overflow-y-auto">
                {filteredItems.map((it) => {
                  const checked = !excludedIds.has(it.id);
                  const fitColor = FIT_META[it.predicted_label]?.color ?? "#DC2626";
                  return (
                    <label
                      key={it.id}
                      className={cn(
                        "flex w-full min-w-0 cursor-pointer items-center gap-2.5 px-3.5 py-2 text-[12px] transition-colors",
                        checked ? "bg-white hover:bg-[#FEF2F2]/40" : "bg-[#F8FAFC] opacity-60"
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleItem(it.id)}
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="truncate font-bold text-[#111111]">
                            {it.candidate_name}
                          </span>
                          <StatusBadge
                            status={it.status}
                            className="shrink-0 text-[10px]"
                          />
                          <FitBadge
                            label={it.predicted_label}
                            className="shrink-0 text-[10px]"
                          />
                          {it.is_demo_email && (
                            <span
                              title="Hồ sơ mẫu: nhận thông báo trong hệ thống, không gửi email SMTP ra ngoài"
                              className="shrink-0 rounded-full bg-[#F1F5F9] px-1.5 py-0.2 text-[10px] font-semibold text-[#64748B]"
                            >
                              Mẫu
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {it.candidate_email} · Nộp{" "}
                          {formatShortDate(it.applied_at)}
                        </p>
                      </div>
                      <span
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[#F8FAFC] px-2 py-0.5 text-[12px] font-bold tabular-nums"
                        style={{ color: fitColor }}
                      >
                        <Sparkles className="size-3" />
                        {Math.round(it.match_score)}đ
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bước 3: Lý do, lời nhắn & kênh gửi */}
          <div className="space-y-3">
            <div>
              <Label className="mb-1 block text-[12px] font-bold text-[#334155]">
                Lý do từ chối lưu lịch sử *
              </Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger className="h-9 w-full rounded-[10px] border-[#D9D9D9] bg-white text-[12.5px] font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REJECTION_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label className="text-[12px] font-bold text-[#334155]">
                  Nội dung thông báo / thư từ chối gửi ứng viên
                </Label>
                {customMessage !== DEFAULT_REJECTION_MESSAGE_TEMPLATE && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={() =>
                      setCustomMessage(DEFAULT_REJECTION_MESSAGE_TEMPLATE)
                    }
                    className="h-auto gap-1 p-0 text-[11px] font-semibold text-[#306BD9]"
                  >
                    <RotateCcw className="size-3" />
                    Dùng mẫu mặc định
                  </Button>
                )}
              </div>
              <Textarea
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="rounded-xl border-[#D9D9D9] text-[12.5px] leading-relaxed"
                placeholder="Nhập lời nhắn lịch sự gửi tới ứng viên..."
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Hỗ trợ tự động điền tên:{" "}
                <code className="rounded bg-[#F1F5F9] px-1 text-[#334155]">
                  {"{ten_ung_vien}"}
                </code>
                ,{" "}
                <code className="rounded bg-[#F1F5F9] px-1 text-[#334155]">
                  {"{vi_tri}"}
                </code>
                ,{" "}
                <code className="rounded bg-[#F1F5F9] px-1 text-[#334155]">
                  {"{cong_ty}"}
                </code>
                . Không tiết lộ điểm AI nội bộ (QT-04).
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px]">
              <div className="flex items-center gap-2 font-semibold text-[#1E293B]">
                <Bell className="size-4 shrink-0 text-[#306BD9]" />
                <span>
                  Luôn gửi <strong>Thông báo trong hệ thống</strong> cho toàn bộ{" "}
                  <strong>{selectedItems.length}</strong> ứng viên đã chọn.
                </span>
              </div>

              <label
                className={cn(
                  "flex items-start gap-2.5 pt-1",
                  smtpConfigured
                    ? "cursor-pointer text-[#334155]"
                    : "cursor-not-allowed text-[#94A3B8]"
                )}
              >
                <Checkbox
                  checked={smtpConfigured && sendEmail}
                  disabled={!smtpConfigured}
                  onCheckedChange={(checked) => setSendEmail(Boolean(checked))}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Mail className="size-3.5 text-[#306BD9]" />
                    <span>Gửi kèm Email từ chối qua SMTP</span>
                  </div>
                  {!smtpConfigured ? (
                    <p className="text-[11px] text-[#94A3B8]">
                      Chưa cấu hình SMTP trên máy chủ (chỉ gửi thông báo nội bộ).
                    </p>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-[#64748B]">
                      Sẽ gửi email thật tới{" "}
                      <strong className="text-[#15803D]">
                        {selectedRealEmails} ứng viên tự đăng ký
                      </strong>
                      {selectedDemoEmails > 0
                        ? ` · tự động bỏ qua gửi SMTP cho ${selectedDemoEmails} hồ sơ mẫu để tránh spam.`
                        : "."}
                    </p>
                  )}
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#FAFBFE] px-6 py-3.5">
          <span className="text-[11.5px] font-medium text-[#64748B]">
            {excludedIds.size > 0
              ? `Đang giữ lại ${excludedIds.size} hồ sơ ngoại lệ`
              : "Có thể bỏ tick từng ứng viên ở trên để giữ lại"}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-9 rounded-full border-[#D9D9D9] bg-white px-4 text-[12.5px] font-bold text-[#444444]"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                rejectMut.isPending ||
                previewQ.isFetching ||
                selectedItems.length === 0
              }
              onClick={() => void handleConfirm()}
              className="h-9 rounded-full bg-[#DC2626] px-5 text-[12.5px] font-bold text-white hover:bg-[#B91C1C]"
            >
              {rejectMut.isPending && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Gửi từ chối ({selectedItems.length} hồ sơ)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
