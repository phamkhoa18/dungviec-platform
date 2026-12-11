"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  CalendarClock,
  Eye,
  FileText,
  Filter,
  Gauge,
  Loader2,
  Sparkles,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/hr/hr-shell";
import { EmptyState, ErrorState, Panel } from "@/components/hr/ui-parts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHrAnalytics } from "@/hooks/hr/use-hr-data";
import { useAuth } from "@/hooks/use-auth";
import { FIT_META } from "@/lib/ai-thresholds";
import { JOB_STATUS_META } from "@/lib/recruitment/status";
import { cn } from "@/lib/utils";

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  badge,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  sub: string;
  badge?: string;
  href: string;
}) {
  return (
    <Link href={href} className="group block h-full">
      <Panel className="flex h-full flex-col justify-between p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_24px_rgba(48,107,217,0.12)]">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13px] font-bold text-[#555555]">{label}</p>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#EBF2FF] text-[#306BD9]">
            <Icon className="size-[18px]" />
          </span>
        </div>
        <div className="my-2 flex items-baseline gap-2">
          <p className="text-[30px] leading-none font-bold tracking-tight text-[#111111] tabular-nums">
            {value}
          </p>
          {badge && (
            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
              {badge}
            </span>
          )}
        </div>
        <p className="text-[12px] text-[#777777]">{sub}</p>
      </Panel>
    </Link>
  );
}

const PERIOD_OPTIONS = [
  { days: 7, label: "7 ngày" },
  { days: 14, label: "14 ngày" },
  { days: 30, label: "30 ngày" },
  { days: 90, label: "90 ngày" },
] as const;

/** Chia phần trăm bằng quy tắc số dư lớn nhất để tổng 3 nhóm luôn đúng 100%. */
function splitFitPercentages(
  good: number,
  potential: number,
  noFit: number
): [number, number, number] {
  const total = good + potential + noFit;
  if (total <= 0) return [0, 0, 0];
  const raw = [good, potential, noFit].map((v) => (v / total) * 100);
  const floored = raw.map((v) => Math.floor(v));
  const rem = 100 - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < rem; i++) {
    floored[order[i % order.length].idx] += 1;
  }
  return floored as [number, number, number];
}

export default function HrOverviewPage() {
  const { user, company } = useAuth();
  const [days, setDays] = useState<number>(30);
  const analyticsQ = useHrAnalytics(days);

  const data = analyticsQ.data;
  const kpis = data?.kpis;
  const fitTotal =
    (data?.fit_distribution.good ?? 0) +
    (data?.fit_distribution.potential ?? 0) +
    (data?.fit_distribution.no_fit ?? 0);
  const rejectedCount = data?.status_breakdown?.rejected ?? 0;
  const pendingCount = data?.status_breakdown?.pending ?? 0;

  return (
    <>
      <PageHeader
        title={`Xin chào, ${user?.full_name ?? "Nhà tuyển dụng"}`}
        subtitle={
          company
            ? `Bảng điều khiển tuyển dụng & phân tích hiệu quả AI của ${company.company_name}`
            : "Bảng điều khiển tuyển dụng & phân tích hiệu quả AI"
        }
        actions={
          <Button
            asChild
            variant="outline"
            className="h-9 gap-1.5 rounded-full border-[#DCE6F7] bg-white px-4 text-[12.5px] font-bold text-[#306BD9] hover:border-[#306BD9] hover:bg-[#F5F9FF] hover:text-[#306BD9]"
          >
            <Link href="/nha-tuyen-dung/ung-vien">
              <Users className="size-3.5" />
              Xem hồ sơ ứng viên
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        }
      />

      {analyticsQ.isError ? (
        <Panel>
          <ErrorState
            message={analyticsQ.error.message}
            onRetry={() => analyticsQ.refetch()}
          />
        </Panel>
      ) : analyticsQ.isLoading || !data || !kpis ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Cảnh báo tin sắp hết hạn */}
          {data.expiring_jobs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[13px] text-[#92400E]">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="size-5 shrink-0 text-[#D97706]" />
                <span>
                  Có <strong>{data.expiring_jobs.length} tin tuyển dụng</strong>{" "}
                  sắp hết hạn trong 7 ngày tới:{" "}
                  {data.expiring_jobs.map((j) => j.title).join(", ")}.
                </span>
              </div>
              <Link
                href="/nha-tuyen-dung/tin-tuyen-dung"
                className="font-bold text-[#B45309] underline"
              >
                Gia hạn ngay &rarr;
              </Link>
            </div>
          )}

          {/* 4 Thẻ KPI chính */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              icon={Briefcase}
              label="Tin đang tuyển"
              value={kpis.active_jobs}
              sub={`${kpis.total_jobs} tổng số tin · ${kpis.total_views} lượt xem`}
              href="/nha-tuyen-dung/tin-tuyen-dung"
            />
            <KpiCard
              icon={FileText}
              label="Tổng hồ sơ ứng tuyển"
              value={kpis.total_applications}
              badge={
                kpis.new_applications_7d > 0
                  ? `+${kpis.new_applications_7d} tuần này`
                  : undefined
              }
              sub={
                [
                  kpis.unviewed > 0
                    ? `${kpis.unviewed} hồ sơ chưa xem`
                    : "Đã xem hết hồ sơ mới",
                  rejectedCount > 0 ? `${rejectedCount} đã từ chối` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              }
              href="/nha-tuyen-dung/ung-vien"
            />
            <KpiCard
              icon={Award}
              label="Phỏng vấn & Trúng tuyển"
              value={`${kpis.interviewing} / ${kpis.hired}`}
              sub={
                kpis.avg_time_to_hire_days != null
                  ? `Thời gian tuyển TB: ${kpis.avg_time_to_hire_days} ngày`
                  : "Đang phỏng vấn / Đã trúng tuyển"
              }
              href="/nha-tuyen-dung/lich-phong-van"
            />
            <KpiCard
              icon={Gauge}
              label="Điểm phù hợp AI TB"
              value={kpis.avg_ai_score != null ? `${kpis.avg_ai_score}/100` : "—"}
              sub={`${data.fit_distribution.good} Rất phù hợp · ${data.fit_distribution.potential} Tiềm năng`}
              href="/nha-tuyen-dung/ung-vien"
            />
          </div>

          {/* Hàng 2: Phễu chuyển đổi tuyển dụng + Biểu đồ hồ sơ theo ngày */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <Panel className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-1.5 text-[15px] font-bold">
                    <Filter className="size-4 text-[#306BD9]" />
                    Phễu chuyển đổi tuyển dụng
                  </h2>
                  <p className="text-[12px] text-[#777777]">
                    Tỷ lệ ứng viên đi qua từng vòng xét duyệt
                  </p>
                </div>
                <Link
                  href="/nha-tuyen-dung/ung-vien?view=kanban"
                  className="text-[12.5px] font-bold text-[#306BD9] hover:underline"
                >
                  Mở bảng Kanban &rarr;
                </Link>
              </div>

              <div className="space-y-3">
                {data.funnel
                  .filter(
                    (step) =>
                      step.key !== "views" ||
                      (step.value > 0 && step.value >= kpis.total_applications)
                  )
                  .map((step, idx, arr) => {
                    const maxVal = Math.max(
                      1,
                      ...arr.map((s) => s.value)
                    );
                    const pctWidth =
                      step.value <= 0
                        ? 0
                        : Math.max(3, Math.round((step.value / maxVal) * 100));
                    const baseApps = Math.max(1, kpis.total_applications);
                    const rateLabel =
                      step.key === "views"
                        ? `${step.value} lượt`
                        : `${step.value} HS (${Math.round(
                            (step.value / baseApps) * 100
                          )}%)`;
                    return (
                      <div key={step.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[12.5px]">
                          <span className="font-semibold text-[#334155]">
                            {idx + 1}. {step.label}
                          </span>
                          <span
                            className={cn(
                              "font-bold tabular-nums",
                              step.value > 0 ? "text-[#1E3A8A]" : "text-[#94A3B8]"
                            )}
                          >
                            {rateLabel}
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF2F6]">
                          {pctWidth > 0 && (
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#306BD9] to-[#60A5FA] transition-all"
                              style={{ width: `${pctWidth}%` }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {(pendingCount > 0 || rejectedCount > 0) && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                  {pendingCount > 0 && (
                    <Link
                      href="/nha-tuyen-dung/ung-vien?status=pending"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 font-semibold text-[#B45309] transition-colors hover:bg-[#FEF3C7]"
                    >
                      <span className="size-1.5 rounded-full bg-[#F59E0B]" />
                      Chờ xử lý: {pendingCount}
                    </Link>
                  )}
                  {rejectedCount > 0 && (
                    <Link
                      href="/nha-tuyen-dung/ung-vien?status=rejected"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                    >
                      <span className="size-1.5 rounded-full bg-[#EF4444]" />
                      Đã từ chối: {rejectedCount}
                    </Link>
                  )}
                </div>
              )}

              {/* Phân bố AI ngay bên dưới phễu */}
              <div className="mt-4 border-t border-[#F0F2F6] pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#334155]">
                    <Sparkles className="size-3.5 text-[#306BD9]" />
                    Phân bố kết quả chấm điểm AI
                  </span>
                  <span className="text-[11.5px] text-[#64748B]">
                    {fitTotal} hồ sơ đã chấm
                  </span>
                </div>
                {fitTotal === 0 ? (
                  <p className="text-[12px] text-[#94A3B8]">
                    Chưa có hồ sơ nào được chấm điểm.
                  </p>
                ) : (
                  <>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-[#EEF1F6]">
                      <div
                        style={{
                          width: `${(data.fit_distribution.good / fitTotal) * 100}%`,
                          backgroundColor: FIT_META["Good Fit"].color,
                        }}
                      />
                      <div
                        style={{
                          width: `${(data.fit_distribution.potential / fitTotal) * 100}%`,
                          backgroundColor: FIT_META["Potential Fit"].color,
                        }}
                      />
                      <div
                        style={{
                          width: `${(data.fit_distribution.no_fit / fitTotal) * 100}%`,
                          backgroundColor: FIT_META["No Fit"].color,
                        }}
                      />
                    </div>
                    {(() => {
                      const [pctGood, pctPotential, pctNoFit] =
                        splitFitPercentages(
                          data.fit_distribution.good,
                          data.fit_distribution.potential,
                          data.fit_distribution.no_fit
                        );
                      return (
                        <div className="mt-2.5 grid grid-cols-3 gap-2 text-[12px]">
                          <Link
                            href="/nha-tuyen-dung/ung-vien?fit=Good+Fit"
                            className="rounded-xl bg-[#F0FDF4] px-2.5 py-2 transition-colors hover:bg-[#DCFCE7]"
                          >
                            <p className="font-bold text-[#15803D]">
                              {data.fit_distribution.good} {FIT_META["Good Fit"].label}
                            </p>
                            <p className="text-[11px] font-semibold text-[#16A34A] tabular-nums">
                              {pctGood}% tổng hồ sơ
                            </p>
                          </Link>
                          <Link
                            href="/nha-tuyen-dung/ung-vien?fit=Potential+Fit"
                            className="rounded-xl bg-[#FFFBEB] px-2.5 py-2 transition-colors hover:bg-[#FEF3C7]"
                          >
                            <p className="font-bold text-[#B45309]">
                              {data.fit_distribution.potential} {FIT_META["Potential Fit"].label}
                            </p>
                            <p className="text-[11px] font-semibold text-[#D97706] tabular-nums">
                              {pctPotential}% tổng hồ sơ
                            </p>
                          </Link>
                          <Link
                            href="/nha-tuyen-dung/ung-vien?fit=No+Fit"
                            className="rounded-xl bg-[#FEF2F2] px-2.5 py-2 transition-colors hover:bg-[#FEE2E2]"
                          >
                            <p className="font-bold text-[#B91C1C]">
                              {data.fit_distribution.no_fit} {FIT_META["No Fit"].label}
                            </p>
                            <p className="text-[11px] font-semibold text-[#DC2626] tabular-nums">
                              {pctNoFit}% tổng hồ sơ
                            </p>
                          </Link>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </Panel>

            {/* Biểu đồ lượng hồ sơ theo ngày */}
            <Panel className="flex flex-col justify-between p-5">
              <div>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-1.5 text-[15px] font-bold">
                      <TrendingUp className="size-4 text-[#306BD9]" />
                      Xu hướng nộp hồ sơ
                      {analyticsQ.isFetching && (
                        <Loader2 className="size-3.5 animate-spin text-[#306BD9]" />
                      )}
                    </h2>
                    <p className="text-[12px] text-[#777777]">
                      {days <= 14
                        ? "Số lượng CV gửi vào hệ thống theo ngày"
                        : days <= 30
                          ? "Số lượng CV gửi vào hệ thống (nhóm mỗi 2 ngày)"
                          : "Số lượng CV gửi vào hệ thống theo tuần"}
                    </p>
                  </div>

                  <div className="inline-flex rounded-full bg-[#F1F5F9] p-0.5">
                    {PERIOD_OPTIONS.map((opt) => (
                      <Button
                        key={opt.days}
                        type="button"
                        variant={days === opt.days ? "default" : "ghost"}
                        size="xs"
                        onClick={() => setDays(opt.days)}
                        className={cn(
                          "h-6.5 rounded-full px-2.5 text-[11px] font-bold whitespace-nowrap",
                          days === opt.days
                            ? "bg-[#306BD9] text-white shadow-2xs hover:bg-[#2458BD]"
                            : "text-[#64748B] hover:bg-transparent hover:text-[#1E293B]"
                        )}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {(() => {
                  // Gộp cột hợp lý theo khoảng thời gian đã chọn (7/14 ngày: theo ngày; 30 ngày: gộp 2 ngày; 90 ngày: theo tuần)
                  const bucketSize = days <= 14 ? 1 : days <= 30 ? 2 : 7;
                  const buckets: {
                    key: string;
                    label: string;
                    title: string;
                    applications: number;
                  }[] = [];
                  for (let i = 0; i < data.daily.length; i += bucketSize) {
                    const chunk = data.daily.slice(i, i + bucketSize);
                    const sum = chunk.reduce((s, x) => s + x.applications, 0);
                    const first = chunk[0].date;
                    const last = chunk[chunk.length - 1].date;
                    const short = (iso: string) => {
                      const [, m, d] = iso.split("-");
                      return `${d}/${m}`;
                    };
                    buckets.push({
                      key: first,
                      label: short(first),
                      title:
                        first === last
                          ? `${short(first)}: ${sum} hồ sơ`
                          : `${short(first)} – ${short(last)}: ${sum} hồ sơ`,
                      applications: sum,
                    });
                  }
                  const totalInPeriod = buckets.reduce(
                    (s, b) => s + b.applications,
                    0
                  );
                  const maxBucket = Math.max(
                    1,
                    ...buckets.map((b) => b.applications)
                  );

                  if (totalInPeriod === 0) {
                    return (
                      <div className="mt-4 flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#DCE4F0] bg-[#F8FAFC] px-4 text-center">
                        <TrendingUp className="size-6 text-[#94A3B8]" />
                        <p className="text-[13px] font-bold text-[#334155]">
                          Chưa có hồ sơ nộp mới trong {days} ngày gần đây
                        </p>
                        <p className="max-w-xs text-[11.5px] text-[#64748B]">
                          {days < 90
                            ? "Các hồ sơ hiện có được nộp trước khoảng thời gian này."
                            : "Khi ứng viên nộp CV mới, biểu đồ xu hướng sẽ cập nhật tại đây."}
                        </p>
                        {days < 90 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setDays(90)}
                            className="mt-1 h-7.5 rounded-full border-[#BFDBFE] bg-white px-3 text-[11.5px] font-bold text-[#306BD9] hover:bg-[#EBF2FF]"
                          >
                            Xem dữ liệu 90 ngày qua
                          </Button>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="mt-4 rounded-xl border border-[#EEF2F7] bg-[#F8FAFC] px-3 pt-4 pb-2.5">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                        <span>
                          Tổng cộng:{" "}
                          <strong className="text-[#1E3A8A]">
                            {totalInPeriod} hồ sơ
                          </strong>
                        </span>
                        <span>
                          {bucketSize === 1
                            ? "Theo ngày"
                            : bucketSize === 2
                              ? "Gộp mỗi 2 ngày"
                              : "Theo tuần"}
                        </span>
                      </div>
                      <div className="flex h-36 items-end gap-1.5">
                        {buckets.map((b) => {
                          const hPct =
                            b.applications <= 0
                              ? 0
                              : Math.max(
                                  10,
                                  Math.round((b.applications / maxBucket) * 100)
                                );
                          return (
                            <div
                              key={b.key}
                              className="flex min-w-0 flex-1 flex-col items-center gap-1"
                              title={b.title}
                            >
                              <span className="h-3.5 text-[10px] font-bold text-[#306BD9] tabular-nums">
                                {b.applications > 0 ? b.applications : ""}
                              </span>
                              <div className="flex h-24 w-full items-end justify-center border-b border-[#E2E8F0]">
                                {hPct > 0 ? (
                                  <div
                                    className="w-full max-w-[24px] rounded-t-md bg-gradient-to-t from-[#306BD9] to-[#60A5FA] transition-all"
                                    style={{ height: `${hPct}%` }}
                                  />
                                ) : (
                                  <div className="h-[2px] w-full max-w-[16px] rounded-full bg-[#E2E8F0]" />
                                )}
                              </div>
                              <span className="truncate text-[9.5px] font-medium text-[#64748B]">
                                {b.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Lịch phỏng vấn sắp tới */}
              <div className="mt-4 border-t border-[#F0F2F6] pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#222222]">
                    <CalendarClock className="size-4 text-[#6D28D9]" />
                    Lịch phỏng vấn sắp tới (
                    {data.upcoming_interviews.length})
                  </span>
                  <Link
                    href="/nha-tuyen-dung/lich-phong-van"
                    className="text-[12px] font-bold text-[#306BD9] hover:underline"
                  >
                    Xem lịch &rarr;
                  </Link>
                </div>
                {data.upcoming_interviews.length === 0 ? (
                  <p className="text-[12px] text-[#94A3B8]">
                    Chưa có buổi phỏng vấn nào được lên lịch trong thời gian
                    tới.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data.upcoming_interviews.slice(0, 3).map((iv) => (
                      <li
                        key={iv.id}
                        className="flex items-center justify-between rounded-xl bg-[#F5F9FF] px-3 py-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#1E3A8A]">
                            {iv.candidate_name} · {iv.job_title}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {new Date(iv.scheduled_at).toLocaleString("vi-VN", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}{" "}
                            ·{" "}
                            {iv.mode === "online" ? "Trực tuyến" : "Trực tiếp"}
                          </p>
                        </div>
                        <Link
                          href={`/nha-tuyen-dung/ung-vien?appId=${iv.application_id}`}
                          className="shrink-0 font-bold text-[#306BD9] hover:underline"
                        >
                          Chi tiết
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Panel>
          </div>

          {/* Hàng 3: Hiệu quả theo từng tin tuyển dụng + Hoạt động gần đây */}
          <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F2F6] px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold">
                    Hiệu quả theo từng tin tuyển dụng
                  </h2>
                  <p className="text-[12px] text-[#777777]">
                    Thống kê lượt xem, lượng CV và chất lượng ứng viên theo vị
                    trí
                  </p>
                </div>
                <Link
                  href="/nha-tuyen-dung/tin-tuyen-dung"
                  className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-bold text-[#306BD9] hover:underline"
                >
                  Quản lý tin <ArrowRight className="size-3.5" />
                </Link>
              </div>

              {data.per_job.length === 0 ? (
                <EmptyState
                  title="Chưa có tin tuyển dụng nào"
                  hint="Hãy đăng tin tuyển dụng để bắt đầu thu hút ứng viên."
                />
              ) : (
                <>
                  {/* Thẻ gọn trên mobile (< 900px) để không bị tràn cột */}
                  <div className="divide-y divide-[#F0F2F6] md:hidden">
                    {data.per_job.slice(0, 8).map((j) => {
                      const st =
                        JOB_STATUS_META[j.status] ?? JOB_STATUS_META.active;
                      return (
                        <div key={j.id} className="space-y-2 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/nha-tuyen-dung/ung-vien?jobId=${j.id}`}
                                className="block font-bold leading-snug text-[#111111] hover:text-[#306BD9]"
                              >
                                {j.title}
                              </Link>
                              {j.new_count > 0 && (
                                <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                                  +{j.new_count} mới
                                </span>
                              )}
                            </div>
                            <span
                              className={cn(
                                "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold",
                                st.badge
                              )}
                            >
                              {st.label}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2 text-center text-[11.5px]">
                            <div>
                              <p className="text-[#64748B]">Lượt xem</p>
                              <p className="font-bold text-[#334155]">{j.view_count}</p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Hồ sơ</p>
                              <Link
                                href={`/nha-tuyen-dung/ung-vien?jobId=${j.id}`}
                                className="font-bold text-[#306BD9] hover:underline"
                              >
                                {j.applications_count}
                              </Link>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Rất hợp</p>
                              <p className="font-bold text-[#15803D]">{j.good_fit_count}</p>
                            </div>
                            <div>
                              <p className="text-[#64748B]">Điểm TB</p>
                              <p className="font-bold text-[#1E3A8A]">{j.avg_ai_score ?? "—"}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bảng đầy đủ trên desktop (>= 900px) */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-[12.5px]">
                      <thead className="bg-[#F8FAFC] text-left text-[11px] font-bold uppercase text-[#64748B]">
                        <tr>
                          <th className="px-4 py-2.5 whitespace-nowrap">Vị trí</th>
                          <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Lượt xem</th>
                          <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Hồ sơ</th>
                          <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Rất hợp</th>
                          <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Điểm TB</th>
                          <th className="px-4 py-2.5 text-right whitespace-nowrap">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F2F6]">
                        {data.per_job.slice(0, 8).map((j) => {
                          const st =
                            JOB_STATUS_META[j.status] ?? JOB_STATUS_META.active;
                          return (
                            <tr key={j.id} className="hover:bg-[#FAFBFE]">
                              <td className="px-4 py-3">
                                <Link
                                  href={`/nha-tuyen-dung/ung-vien?jobId=${j.id}`}
                                  className="font-bold text-[#111111] hover:text-[#306BD9]"
                                >
                                  {j.title}
                                </Link>
                                {j.new_count > 0 && (
                                  <span className="ml-1.5 inline-block whitespace-nowrap rounded-full bg-[#FEE2E2] px-1.5 py-0.2 text-[10px] font-bold text-[#DC2626]">
                                    +{j.new_count} mới
                                  </span>
                                )}
                              </td>
                              <td className="px-2.5 py-3 text-center text-[#64748B]">
                                <span className="inline-flex items-center gap-1">
                                  <Eye className="size-3" />
                                  {j.view_count}
                                </span>
                              </td>
                              <td className="px-2.5 py-3 text-center font-bold text-[#306BD9]">
                                <Link
                                  href={`/nha-tuyen-dung/ung-vien?jobId=${j.id}`}
                                  className="inline-flex items-center gap-1 hover:underline"
                                >
                                  <Users className="size-3" />
                                  {j.applications_count}
                                </Link>
                              </td>
                              <td className="px-2.5 py-3 text-center font-bold text-[#15803D]">
                                {j.good_fit_count}
                              </td>
                              <td className="px-2.5 py-3 text-center font-bold text-[#1E3A8A]">
                                {j.avg_ai_score ?? "—"}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <span
                                  className={cn(
                                    "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold",
                                    st.badge
                                  )}
                                >
                                  {st.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Panel>

            {/* Hoạt động gần đây */}
            <Panel className="p-5">
              <h2 className="flex items-center gap-1.5 text-[15px] font-bold">
                <Activity className="size-4 text-[#306BD9]" />
                Hoạt động tuyển dụng gần đây
              </h2>
              <p className="mb-3 text-[12px] text-[#777777]">
                Nhật ký ứng viên nộp đơn và thay đổi trạng thái
              </p>

              {data.recent_activity.length === 0 ? (
                <p className="py-8 text-center text-[12.5px] text-[#94A3B8]">
                  Chưa có hoạt động nào được ghi nhận.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {data.recent_activity.slice(0, 8).map((act, idx) => (
                    <li key={`${act.at}-${idx}`}>
                      <Link
                        href={act.link}
                        className="flex items-start gap-2.5 rounded-xl p-2 text-[12.5px] transition-colors hover:bg-[#F8FAFC]"
                      >
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            act.type === "application"
                              ? "bg-[#306BD9]"
                              : act.text.toLowerCase().includes("từ chối") ||
                                  act.text.toLowerCase().includes("rút đơn")
                                ? "bg-[#EF4444]"
                                : "bg-[#16A34A]"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="leading-snug font-medium text-[#222222]">
                            {act.text}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                            {new Date(act.at).toLocaleString("vi-VN", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
