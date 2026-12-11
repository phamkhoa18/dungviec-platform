"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  CalendarClock,
  Clock,
  EyeOff,
  LayoutDashboard,
  Loader2,
  PlusCircle,
  Search,
  Sparkles,
  UserX,
} from "lucide-react";
import { FitBadge, StatusBadge } from "@/components/hr/ui-parts";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useHrApplicationsPage, useHrJobs } from "@/hooks/hr/use-hr-data";
import { FIT_META } from "@/lib/ai-thresholds";
import { matchesSearchQuery } from "@/lib/utils";

export function HrQuickSearch({
  onCreateJob,
}: {
  onCreateJob: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => clearTimeout(t);
  }, [query, open]);

  const jobsQ = useHrJobs();
  const appsQ = useHrApplicationsPage(
    {
      q: debouncedQuery,
      sortBy: "score_desc",
      page: 1,
      limit: 6,
    },
    open
  );

  const matchedJobs = useMemo(() => {
    const all = (jobsQ.data ?? []).filter((j) => j.status !== "archived");
    const q = query.trim();
    const list = q
      ? all.filter((j) =>
          matchesSearchQuery(
            q,
            j.title,
            j.location,
            j.job_category,
            j.required_skills
          )
        )
      : all;
    return list.slice(0, 5);
  }, [jobsQ.data, query]);

  const apps = useMemo(
    () => appsQ.data?.applications ?? [],
    [appsQ.data?.applications]
  );

  const quickActions = useMemo(() => {
    const base = [
      {
        id: "unsuitable",
        label: "Xem CV chưa phù hợp (No Fit)",
        keywords: "tu choi chua phu hop no fit hang loat",
        icon: UserX,
        run: () => router.push("/nha-tuyen-dung/ung-vien?fit=No+Fit"),
      },
      {
        id: "unviewed",
        label: "Xem hồ sơ mới chưa xem",
        keywords: "chua xem ho so moi unviewed",
        icon: EyeOff,
        run: () => router.push("/nha-tuyen-dung/ung-vien?unviewed=1"),
      },
      {
        id: "newest",
        label: "Sắp xếp ứng viên theo ngày nộp mới nhất",
        keywords: "sap xep ngay nop moi nhat cv",
        icon: Clock,
        run: () => router.push("/nha-tuyen-dung/ung-vien?sortBy=newest"),
      },
      {
        id: "create-job",
        label: "Đăng tin tuyển dụng mới",
        keywords: "dang tin tao tin tuyen dung moi",
        icon: PlusCircle,
        run: () => onCreateJob(),
      },
      {
        id: "interviews",
        label: "Mở lịch phỏng vấn",
        keywords: "lich phong van interview",
        icon: CalendarClock,
        run: () => router.push("/nha-tuyen-dung/lich-phong-van"),
      },
      {
        id: "overview",
        label: "Tổng quan & thống kê tuyển dụng",
        keywords: "tong quan bao cao thong ke dashboard",
        icon: LayoutDashboard,
        run: () => router.push("/nha-tuyen-dung/tong-quan"),
      },
    ];
    const q = query.trim();
    if (!q) return base;
    return base.filter((a) => matchesSearchQuery(q, a.label, a.keywords));
  }, [query, router, onCreateJob]);

  const [selectedValue, setSelectedValue] = useState<string>("");

  const firstSelectableValue = useMemo(() => {
    if (apps.length > 0) return `app-${apps[0].id}`;
    if (matchedJobs.length > 0) return `job-${matchedJobs[0].id}`;
    if (quickActions.length > 0) return `act-${quickActions[0].id}`;
    return "";
  }, [apps, matchedJobs, quickActions]);

  const effectiveSelectedValue = selectedValue || firstSelectableValue;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    setSelectedValue("");
    if (!next) {
      setQuery("");
      setDebouncedQuery("");
    }
  }

  function runAndClose(fn: () => void) {
    handleOpenChange(false);
    fn();
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        aria-label="Tìm kiếm nhanh ứng viên và tin tuyển dụng"
        className="size-8.5 shrink-0 gap-1.5 rounded-full border-[#DCE6F7] bg-[#F8FAFC] p-0 text-[12.5px] font-medium whitespace-nowrap text-[#525E71] hover:border-[#306BD9] hover:bg-[#F2F7FF] hover:text-[#306BD9] sm:h-9 sm:w-auto sm:px-2.5 xl:px-3"
      >
        <Search className="size-3.5 shrink-0" />
        <span className="hidden xl:inline">Tìm nhanh</span>
        <kbd className="hidden rounded-md border border-[#CBD5E1] bg-white px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#64748B] sm:inline-block">
          Ctrl K
        </kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Tìm kiếm nhanh Nhà tuyển dụng"
        description="Tìm nhanh ứng viên theo tên, email, SĐT, kỹ năng hoặc nhảy tới tin tuyển dụng và thao tác nhanh."
        showCloseButton
        className="top-[12%] sm:max-w-[600px]"
      >
        <Command
          shouldFilter={false}
          value={effectiveSelectedValue}
          onValueChange={setSelectedValue}
        >
          <div className="pr-8">
            <CommandInput
              value={query}
              onValueChange={(v) => {
                setQuery(v);
                setSelectedValue("");
              }}
              placeholder="Tìm ứng viên (tên, email, SĐT, kỹ năng), tin tuyển dụng..."
            />
          </div>
          <CommandList className="max-h-[410px] px-1 pt-1 pb-2">
            {appsQ.isFetching && (
              <div className="flex items-center gap-2 px-3 py-2 text-[12px] text-[#64748B]">
                <Loader2 className="size-3.5 animate-spin text-[#306BD9]" />
                Đang tìm kiếm...
              </div>
            )}

            {!appsQ.isFetching &&
              apps.length === 0 &&
              matchedJobs.length === 0 &&
              quickActions.length === 0 && (
                <CommandEmpty>
                  Không tìm thấy ứng viên, tin tuyển dụng hoặc lối tắt phù hợp.
                </CommandEmpty>
              )}

            {apps.length > 0 && (
              <CommandGroup
                heading={`Ứng viên (${appsQ.data?.total ?? apps.length})`}
              >
                {apps.map((app) => {
                  const ev = app.ai_evaluation;
                  const scored =
                    ev && ev.evaluation_status !== "pending_evaluation";
                  const color = scored
                    ? FIT_META[ev.predicted_label].color
                    : "#94A3B8";
                  return (
                    <CommandItem
                      key={`app-${app.id}`}
                      value={`app-${app.id}`}
                      onSelect={() =>
                        runAndClose(() =>
                          router.push(
                            `/nha-tuyen-dung/ung-vien?appId=${app.id}&jobId=${app.job_id}`
                          )
                        )
                      }
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <UserAvatar
                          src={app.candidate?.avatar_url}
                          name={app.candidate?.full_name}
                          className="size-8 shrink-0"
                          fallbackClassName="text-[11px]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-bold text-[#111111]">
                              {app.candidate?.full_name ?? "Ứng viên"}
                            </span>
                            <StatusBadge
                              status={app.status}
                              className="shrink-0 text-[10px]"
                            />
                          </div>
                          <p className="truncate text-[11px] text-[#64748B]">
                            {app.candidate?.email || app.job?.title}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {scored && (
                          <FitBadge
                            label={ev.predicted_label}
                            className="hidden text-[10px] sm:inline-flex"
                          />
                        )}
                        <span
                          className="inline-flex min-w-[40px] items-center justify-end gap-0.5 text-[12.5px] font-bold tabular-nums"
                          style={{ color }}
                        >
                          <Sparkles className="size-3" />
                          {scored ? Math.round(ev.match_score) : "—"}
                        </span>
                      </div>
                    </CommandItem>
                  );
                })}
                {(appsQ.data?.total ?? 0) > apps.length && query.trim() && (
                  <CommandItem
                    value="see-all-apps"
                    onSelect={() =>
                      runAndClose(() =>
                        router.push(
                          `/nha-tuyen-dung/ung-vien?q=${encodeURIComponent(query.trim())}`
                        )
                      )
                    }
                    className="cursor-pointer justify-center text-[12px] font-bold text-[#306BD9]"
                  >
                    Xem tất cả {appsQ.data?.total} ứng viên khớp &ldquo;{query.trim()}&rdquo; &rarr;
                  </CommandItem>
                )}
              </CommandGroup>
            )}

            {matchedJobs.length > 0 && (
              <>
                {apps.length > 0 && <CommandSeparator />}
                <CommandGroup heading="Tin tuyển dụng">
                  {matchedJobs.map((job) => (
                    <CommandItem
                      key={`job-${job.id}`}
                      value={`job-${job.id}`}
                      onSelect={() =>
                        runAndClose(() =>
                          router.push(`/nha-tuyen-dung/ung-vien?jobId=${job.id}`)
                        )
                      }
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <Briefcase className="size-4 shrink-0 text-[#306BD9]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-bold text-[#111111]">
                            {job.title}
                          </p>
                          <p className="truncate text-[11px] text-[#64748B]">
                            {job.location}
                            {job.avg_ai_score != null
                              ? ` · Điểm AI TB ${job.avg_ai_score}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#EBF2FF] px-2 py-0.5 text-[11px] font-bold text-[#306BD9]">
                        {job.applications_count} CV
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {quickActions.length > 0 && (
              <>
                {(apps.length > 0 || matchedJobs.length > 0) && (
                  <CommandSeparator />
                )}
                <CommandGroup heading="Lối tắt nhanh">
                  {quickActions.map((act) => (
                    <CommandItem
                      key={act.id}
                      value={`act-${act.id}`}
                      onSelect={() => runAndClose(act.run)}
                      className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium"
                    >
                      <act.icon className="size-4 shrink-0 text-[#306BD9]" />
                      <span>{act.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>

          <div className="flex items-center justify-between border-t border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#64748B]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-[#CBD5E1] bg-white px-1 py-0.2 font-sans text-[10px] font-semibold">
                  ↑↓
                </kbd>
                Di chuyển
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-[#CBD5E1] bg-white px-1 py-0.2 font-sans text-[10px] font-semibold">
                  Enter
                </kbd>
                Mở nhanh
              </span>
            </div>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#CBD5E1] bg-white px-1 py-0.2 font-sans text-[10px] font-semibold">
                Esc
              </kbd>
              Đóng
            </span>
          </div>
        </Command>
      </CommandDialog>
    </>
  );
}
