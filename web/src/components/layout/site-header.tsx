"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Briefcase,
  Building2,
  FileCheck2,
  FileText,
  IdCard,
  KeyRound,
  LogOut,
  Settings,
  LayoutDashboard,
  Users,
  Home,
} from "lucide-react";
import { Logo } from "@/components/shared/brand";
import { NotificationBell } from "@/components/shared/notification-bell";
import { CompanyLogoFrame, UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

const candidateNav = [
  { href: "/", label: "Trang chủ", icon: Home },
  { href: "/viec-lam", label: "Việc làm", icon: Briefcase },
  { href: "/ung-vien/tai-khoan?tab=applications", label: "Đơn của tôi", icon: FileCheck2 },
  { href: "/tai-khoan-demo", label: "TK Demo", icon: KeyRound },
];

const guestNav = [
  { href: "/", label: "Trang chủ", icon: Home },
  { href: "/viec-lam", label: "Việc làm", icon: Briefcase },
  { href: "/tai-khoan-demo", label: "TK Demo", icon: KeyRound },
];

const hrNav = [
  { href: "/", label: "Trang chủ", icon: Home },
  { href: "/viec-lam", label: "Việc làm", icon: Briefcase },
  { href: "/nha-tuyen-dung/tong-quan", label: "Quản lý tuyển dụng", icon: LayoutDashboard },
  { href: "/tai-khoan-demo", label: "TK Demo", icon: KeyRound },
];

const candidateMenu = [
  { href: "/ung-vien/tai-khoan?tab=info", label: "Hồ sơ cá nhân", icon: IdCard },
  { href: "/ung-vien/tai-khoan?tab=cv", label: "CV của tôi", icon: FileText },
  { href: "/ung-vien/tai-khoan?tab=applications", label: "Việc làm đã ứng tuyển", icon: FileCheck2 },
  { href: "/ung-vien/tai-khoan?tab=profile", label: "Cài đặt tài khoản", icon: Settings },
];

const hrMenu = [
  { href: "/nha-tuyen-dung/tong-quan", label: "Bảng điều khiển", icon: LayoutDashboard },
  { href: "/nha-tuyen-dung/tin-tuyen-dung", label: "Tin tuyển dụng", icon: Briefcase },
  { href: "/nha-tuyen-dung/ung-vien", label: "Hồ sơ ứng viên", icon: Users },
  { href: "/nha-tuyen-dung/lich-phong-van", label: "Lịch phỏng vấn", icon: CalendarClock },
  { href: "/nha-tuyen-dung/cong-ty", label: "Thông tin công ty", icon: Building2 },
];

function isActive(pathname: string, href: string, currentTab?: string | null) {
  const [path, query] = href.split("?");
  if (path === "/") return pathname === "/";
  if (!pathname.startsWith(path)) return false;
  if (query) {
    const targetTab = new URLSearchParams(query).get("tab");
    if (targetTab) {
      const effectiveTab = currentTab || "info";
      return effectiveTab === targetTab;
    }
  }
  return true;
}

function SiteHeaderInner({
  transparent,
  useTabFromUrl,
}: {
  transparent?: boolean;
  useTabFromUrl: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = useTabFromUrl ? searchParams.get("tab") : null;
  const { user, company, cvProfiles, isLoading, logout } = useAuth();
  const t = transparent;

  const navItems = !user ? guestNav : user.role === "hr" ? hrNav : candidateNav;
  const menuItems = user?.role === "hr" ? hrMenu : candidateMenu;
  const useCompanyLogo =
    user?.role === "hr" && !user.avatar_url && Boolean(company?.logo_url);
  const coverUrl = user?.role === "hr" ? company?.cover_url : null;

  return (
    <>
      <header
        className={
          t
            ? "relative z-30 bg-transparent"
            : "sticky top-0 z-40 border-b border-[#EBEBEB] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
        }
      >
        <div className="mx-auto flex h-13 max-w-[1140px] items-center justify-between gap-3 px-3 sm:h-14 sm:px-4 xl:px-0">
          <div className="flex shrink-0 items-center gap-6">
            <Logo light={t} />

            <nav className="hidden items-center gap-6 whitespace-nowrap md:flex">
              {navItems.map((n) => {
                const active = isActive(pathname, n.href, currentTab);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    className={`whitespace-nowrap text-[13.5px] transition-colors ${
                      t
                        ? active
                          ? "border-b-2 border-white pb-0.5 font-bold text-white"
                          : "font-medium text-white/85 hover:text-white"
                        : active
                          ? "border-b-2 border-[#2563eb] pb-0.5 font-bold text-[#2563eb]"
                          : "font-medium text-[#555555] hover:text-[#2563eb]"
                    }`}
                  >
                    {n.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2">
            {isLoading ? (
              <div
                aria-hidden="true"
                className="h-9 w-28 animate-pulse rounded-full bg-black/[0.06]"
              />
            ) : user ? (
              <>
                <NotificationBell light={t} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Menu tài khoản"
                      className="h-9 gap-2 rounded-full border-[#D8E5FF] bg-[#F5F9FF] pr-2.5 pl-1.5 text-[#222222] shadow-2xs hover:border-[#306BD9] hover:bg-[#EBF2FF]"
                    >
                      {useCompanyLogo ? (
                        <CompanyLogoFrame
                          src={company?.logo_url}
                          name={company?.company_name}
                          className="size-6.5 rounded-full border-[#DCE6F7]"
                          imgClassName="p-0.5"
                          fallbackClassName="text-[11px]"
                        />
                      ) : (
                        <UserAvatar
                          src={user.avatar_url}
                          name={user.full_name}
                          className="size-6.5"
                          fallbackClassName="text-[12px]"
                        />
                      )}
                      <div className="hidden text-left leading-tight sm:block">
                        <p className="max-w-[120px] truncate text-[12px] font-bold text-[#222222]">
                          {user.full_name}
                        </p>
                        <p className="max-w-[120px] truncate text-[10px] font-semibold text-[#306BD9]">
                          {user.role === "hr"
                            ? company?.company_name || "Nhà tuyển dụng"
                            : "Ứng viên"}
                        </p>
                      </div>
                      <ChevronDown className="size-3.5 text-[#555555]" />
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent
                    align="end"
                    className="w-[276px] overflow-hidden rounded-2xl border-[#E5E9F2] p-0 shadow-[0_14px_38px_rgba(15,23,42,0.14)]"
                  >
                    {/* Thẻ hồ sơ có hỗ trợ ảnh đại diện / logo & ảnh bìa doanh nghiệp */}
                    <div className="relative overflow-hidden border-b border-[#EEF2F7] bg-gradient-to-br from-[#EEF5FF] via-[#F8FAFF] to-white">
                      {coverUrl && (
                        <div className="relative h-14 w-full overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={coverUrl}
                            alt={company?.company_name || "Ảnh bìa"}
                            className="size-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                        </div>
                      )}
                      <div
                        className={cn(
                          "flex items-center gap-3 px-3.5 py-3",
                          coverUrl && "-mt-5 pt-0"
                        )}
                      >
                        {useCompanyLogo ? (
                          <CompanyLogoFrame
                            src={company?.logo_url}
                            name={company?.company_name}
                            className={cn(
                              "size-11 rounded-xl border-white shadow-sm ring-1 ring-[#DCE6F7]",
                              coverUrl && "ring-2 ring-white"
                            )}
                            imgClassName="p-1"
                            fallbackClassName="text-[14px]"
                          />
                        ) : (
                          <UserAvatar
                            src={user.avatar_url}
                            name={user.full_name}
                            className={cn(
                              "size-11 ring-2 ring-white shadow-sm",
                              !coverUrl && "ring-[#DCE6F7]"
                            )}
                            fallbackClassName="text-[14px]"
                          />
                        )}
                        <div
                          className={cn(
                            "min-w-0 flex-1",
                            coverUrl && "pt-5"
                          )}
                        >
                          <div className="flex items-center gap-1">
                            <p className="truncate text-[13.5px] font-bold text-[#0F172A]">
                              {user.full_name}
                            </p>
                            {user.role === "hr" && company?.verified && (
                              <BadgeCheck className="size-3.5 shrink-0 text-[#16A34A]" />
                            )}
                          </div>
                          <p className="truncate text-[11.5px] text-[#64748B]">
                            {user.email}
                          </p>
                          <span className="mt-1 inline-flex max-w-full items-center truncate rounded-full bg-[#DCEBFF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                            <span className="truncate">
                              {user.role === "hr"
                                ? company?.company_name || "Nhà tuyển dụng"
                                : `Ứng viên · ${cvProfiles.length} CV`}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Danh sách điều hướng gọn 1 dòng */}
                    <div className="space-y-0.5 p-1.5">
                      {menuItems.map((m) => {
                        const active = isActive(pathname, m.href, currentTab);
                        return (
                          <DropdownMenuItem
                            key={m.href}
                            asChild
                            className={cn(
                              "group rounded-xl px-2.5 py-2 transition-colors",
                              active
                                ? "bg-[#EBF2FF] text-[#1D4ED8] focus:bg-[#EBF2FF] focus:text-[#1D4ED8]"
                                : "text-[#1E293B] focus:bg-[#F4F7FC] focus:text-[#0F172A]"
                            )}
                          >
                            <Link
                              href={m.href}
                              className="flex w-full cursor-pointer items-center justify-between gap-2.5"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={cn(
                                    "grid size-7 shrink-0 place-items-center rounded-lg transition-colors",
                                    active
                                      ? "bg-[#306BD9] text-white"
                                      : "bg-[#F1F5FD] text-[#306BD9] group-hover:bg-[#E0ECFF]"
                                  )}
                                >
                                  <m.icon className="size-3.5" />
                                </span>
                                <span className="truncate text-[13px] font-semibold">
                                  {m.label}
                                </span>
                              </span>
                              <ChevronRight className="size-3.5 shrink-0 text-[#CBD5E1] transition-transform group-hover:translate-x-0.5 group-hover:text-[#306BD9]" />
                            </Link>
                          </DropdownMenuItem>
                        );
                      })}
                    </div>

                    <DropdownMenuSeparator className="my-0 bg-[#EEF2F7]" />

                    <div className="p-1.5">
                      <DropdownMenuItem
                        onClick={() => logout()}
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
              </>
            ) : (
              <>
                <Link
                  href="/dang-nhap"
                  className="inline-flex h-8.5 items-center rounded-full border border-[#EBEBEB] bg-white px-3 text-[12.5px] font-bold text-[#222222] shadow-2xs transition-colors hover:bg-[#F5F5F5] sm:h-9 sm:px-4 sm:text-[13px]"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/dang-ky"
                  className="inline-flex h-8.5 items-center rounded-full bg-[#306BD9] px-3 text-[12.5px] font-bold text-white shadow-2xs transition-colors hover:bg-[#2456B6] sm:h-9 sm:px-4 sm:text-[13px]"
                >
                  Đăng ký
                </Link>
                <Link
                  href="/dang-nhap?role=hr"
                  className="hidden h-9 items-center gap-1.5 rounded-full bg-[#18181b] px-4 text-[13px] font-bold text-white shadow-2xs transition-colors hover:bg-[#27272a] md:inline-flex"
                >
                  <Briefcase className="size-3.5" />
                  Nhà tuyển dụng
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Thanh điều hướng dưới cùng trên Mobile */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-[#EBEBEB] bg-white/95 px-1 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] backdrop-blur-md md:hidden"
      >
        {navItems.map((item) => {
          const active = isActive(pathname, item.href, currentTab);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] transition-colors ${
                active
                  ? "font-semibold text-[#2563eb]"
                  : "font-medium text-[#666666] hover:text-[#2563eb]"
              }`}
            >
              <Icon className={`size-4.5 ${active ? "text-[#2563eb]" : "text-[#777777]"}`} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function SiteHeader({ transparent }: { transparent?: boolean }) {
  return (
    <Suspense
      fallback={
        <header
          className={
            transparent
              ? "relative z-30 h-14 bg-transparent"
              : "sticky top-0 z-40 h-14 border-b border-[#EBEBEB] bg-white"
          }
        />
      }
    >
      <SiteHeaderInner transparent={transparent} useTabFromUrl />
    </Suspense>
  );
}
