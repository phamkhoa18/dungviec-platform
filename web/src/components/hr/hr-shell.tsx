"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BadgeCheck,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Home,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Users,
  Briefcase,
} from "lucide-react";
import { Logo } from "@/components/shared/brand";
import { NotificationBell } from "@/components/shared/notification-bell";
import { CompanyLogoFrame, UserAvatar } from "@/components/shared/user-avatar";
import { JobFormDialog } from "@/components/hr/job-form-dialog";
import { HrQuickSearch } from "@/components/hr/hr-quick-search";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import type { JobRecord } from "@/lib/db/types";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/nha-tuyen-dung/tong-quan", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/nha-tuyen-dung/tin-tuyen-dung", label: "Tin tuyển dụng", icon: Briefcase },
  { href: "/nha-tuyen-dung/ung-vien", label: "Ứng viên", icon: Users },
  { href: "/nha-tuyen-dung/lich-phong-van", label: "Lịch phỏng vấn", icon: CalendarClock },
  { href: "/nha-tuyen-dung/cong-ty", label: "Công ty", icon: Building2 },
] as const;

type JobDialogApi = { openJobForm: (job?: JobRecord | null) => void };
const JobDialogContext = createContext<JobDialogApi>({ openJobForm: () => {} });

/** Mở form đăng/sửa tin tuyển dụng từ bất kỳ trang nào trong khu HR. */
export function useJobDialog() {
  return useContext(JobDialogContext);
}

export function HrShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, company, logout } = useAuth();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobRecord | null>(null);

  const openJobForm = useCallback((job?: JobRecord | null) => {
    setEditingJob(job ?? null);
    setDialogOpen(true);
  }, []);

  return (
    <JobDialogContext.Provider value={{ openJobForm }}>
      <div className="min-h-screen bg-[#F4F6FA] text-[#222222]">
        <header className="sticky top-0 z-40 border-b border-[#E5E9F2] bg-white/95 backdrop-blur-sm shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4 xl:gap-6">
              <div className="shrink-0 origin-left scale-[0.86] sm:scale-100">
                <Logo />
              </div>
              <nav
                className="hidden items-center gap-0.5 lg:flex xl:gap-1"
                aria-label="Điều hướng nhà tuyển dụng"
              >
                {NAV.map((n) => {
                  const active = pathname.startsWith(n.href);
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition-colors xl:px-3.5",
                        active
                          ? "bg-[#EBF2FF] font-bold text-[#306BD9]"
                          : "font-medium text-[#525E71] hover:bg-[#F4F7FC] hover:text-[#111827]"
                      )}
                    >
                      {n.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <HrQuickSearch onCreateJob={() => openJobForm(null)} />

              <Button
                type="button"
                onClick={() => openJobForm(null)}
                aria-label="Đăng tin tuyển dụng mới"
                className="size-8.5 shrink-0 gap-1.5 rounded-full bg-[#306BD9] p-0 text-[12.5px] font-bold whitespace-nowrap text-white shadow-2xs hover:bg-[#2458BD] sm:h-9 sm:w-auto sm:px-3.5"
              >
                <PlusCircle className="size-4 shrink-0" />
                <span className="hidden sm:inline">Đăng tin</span>
              </Button>

              <NotificationBell />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label="Menu tài khoản"
                    className="h-9 shrink-0 gap-1.5 rounded-full border-[#DCE6F7] bg-[#F8FAFF] pr-2.5 pl-1.5 text-[#1E293B] hover:border-[#306BD9] hover:bg-[#F2F7FF]"
                  >
                    {!user?.avatar_url && company?.logo_url ? (
                      <CompanyLogoFrame
                        src={company.logo_url}
                        name={company.company_name}
                        className="size-6.5 rounded-full border-[#DCE6F7]"
                        imgClassName="p-0.5"
                        fallbackClassName="text-[11px]"
                      />
                    ) : (
                      <UserAvatar
                        src={user?.avatar_url}
                        name={user?.full_name || company?.company_name || "HR"}
                        className="size-6.5 shrink-0"
                        fallbackClassName="bg-[#306BD9] text-[11.5px] text-white"
                      />
                    )}
                    <span className="hidden max-w-[116px] truncate text-[12.5px] font-bold xl:block xl:max-w-[136px]">
                      {company?.company_name ?? user?.full_name}
                    </span>
                    <ChevronDown className="size-3.5 shrink-0 text-[#64748B]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-[276px] overflow-hidden rounded-2xl border-[#E5E9F2] p-0 shadow-[0_14px_38px_rgba(15,23,42,0.14)]"
                >
                  <div className="relative overflow-hidden border-b border-[#EEF2F7] bg-gradient-to-br from-[#EEF5FF] via-[#F8FAFF] to-white">
                    {company?.cover_url && (
                      <div className="relative h-14 w-full overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={company.cover_url}
                          alt={company.company_name}
                          className="size-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                      </div>
                    )}
                    <div
                      className={cn(
                        "flex items-center gap-3 px-3.5 py-3",
                        company?.cover_url && "-mt-5 pt-0"
                      )}
                    >
                      {!user?.avatar_url && company?.logo_url ? (
                        <CompanyLogoFrame
                          src={company.logo_url}
                          name={company.company_name}
                          className={cn(
                            "size-11 rounded-xl border-white shadow-sm ring-1 ring-[#DCE6F7]",
                            company.cover_url && "ring-2 ring-white"
                          )}
                          imgClassName="p-1"
                          fallbackClassName="text-[14px]"
                        />
                      ) : (
                        <UserAvatar
                          src={user?.avatar_url}
                          name={user?.full_name || company?.company_name || "HR"}
                          className={cn(
                            "size-11 ring-2 ring-white shadow-sm",
                            !company?.cover_url && "ring-[#DCE6F7]"
                          )}
                          fallbackClassName="bg-[#306BD9] text-[14px] text-white"
                        />
                      )}
                      <div
                        className={cn(
                          "min-w-0 flex-1",
                          company?.cover_url && "pt-5"
                        )}
                      >
                        <p className="flex min-w-0 items-center gap-1 text-[13.5px] font-bold text-[#0F172A]">
                          <span className="min-w-0 truncate">
                            {user?.full_name ?? company?.company_name ?? "Nhà tuyển dụng"}
                          </span>
                          {company?.verified && (
                            <BadgeCheck className="size-3.5 shrink-0 text-[#16A34A]" />
                          )}
                        </p>
                        <p className="truncate text-[11.5px] text-[#64748B]">
                          {user?.email}
                        </p>
                        {company?.company_name && (
                          <span className="mt-1 inline-flex max-w-full items-center truncate rounded-full bg-[#DCEBFF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                            <span className="truncate">{company.company_name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-0.5 p-1.5">
                    {company?.slug && (
                      <DropdownMenuItem
                        asChild
                        className="group rounded-xl px-2.5 py-2 text-[#1E293B] focus:bg-[#F4F7FC] focus:text-[#0F172A]"
                      >
                        <Link
                          href={`/cong-ty/${company.slug}`}
                          className="flex w-full cursor-pointer items-center justify-between gap-2.5"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#F1F5FD] text-[#306BD9] group-hover:bg-[#E0ECFF]">
                              <ExternalLink className="size-3.5" />
                            </span>
                            <span className="truncate text-[13px] font-semibold">
                              Trang công ty công khai
                            </span>
                          </span>
                          <ChevronRight className="size-3.5 shrink-0 text-[#CBD5E1] transition-transform group-hover:translate-x-0.5 group-hover:text-[#306BD9]" />
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      asChild
                      className="group rounded-xl px-2.5 py-2 text-[#1E293B] focus:bg-[#F4F7FC] focus:text-[#0F172A]"
                    >
                      <Link
                        href="/"
                        className="flex w-full cursor-pointer items-center justify-between gap-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#F1F5FD] text-[#306BD9] group-hover:bg-[#E0ECFF]">
                            <Home className="size-3.5" />
                          </span>
                          <span className="truncate text-[13px] font-semibold">
                            Về trang chủ
                          </span>
                        </span>
                        <ChevronRight className="size-3.5 shrink-0 text-[#CBD5E1] transition-transform group-hover:translate-x-0.5 group-hover:text-[#306BD9]" />
                      </Link>
                    </DropdownMenuItem>
                  </div>

                  <DropdownMenuSeparator className="my-0 bg-[#EEF2F7]" />

                  <div className="p-1.5">
                    <DropdownMenuItem
                      onClick={async () => {
                        await logout();
                        router.push("/dang-nhap?role=hr");
                      }}
                      className="cursor-pointer gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-bold text-[#DC2626] focus:bg-[#FEF2F2] focus:text-[#DC2626]"
                    >
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                        <LogOut className="size-3.5" />
                      </span>
                      Đăng xuất
                    </DropdownMenuItem>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Điều hướng trên màn hình nhỏ — tự cuộn tab đang chọn vào tầm nhìn */}
          <MobileHrNav pathname={pathname} />
        </header>

        <main className="mx-auto max-w-[1280px] px-4 py-5 sm:px-5 md:py-6">{children}</main>
      </div>

      <JobFormDialog open={dialogOpen} onOpenChange={setDialogOpen} job={editingJob} />
    </JobDialogContext.Provider>
  );
}

/** Tiêu đề trang dùng chung cho các trang HR. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[21px] font-bold tracking-tight text-[#0F172A] sm:text-[24px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[13.5px] text-[#64748B]">{subtitle}</p>}
      </div>
      {actions && <div className="min-w-0 max-w-full">{actions}</div>}
    </div>
  );
}

/** Thanh điều hướng cuộn ngang trên mobile tự đưa tab đang chọn vào giữa màn hình. */
function MobileHrNav({ pathname }: { pathname: string }) {
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const centerActive = () => {
      activeRef.current?.scrollIntoView({
        behavior: "auto",
        inline: "center",
        block: "nearest",
      });
    };
    centerActive();
    window.addEventListener("resize", centerActive);
    return () => window.removeEventListener("resize", centerActive);
  }, [pathname]);

  return (
    <nav
      className="flex gap-1 overflow-x-auto border-t border-[#F0F0F0] px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
      aria-label="Điều hướng nhà tuyển dụng"
    >
      {NAV.map((n) => {
        const active = pathname.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            ref={active ? activeRef : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px]",
              active ? "bg-[#EBF2FF] font-bold text-[#306BD9]" : "font-medium text-[#555555]"
            )}
          >
            <n.icon className="size-4" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
