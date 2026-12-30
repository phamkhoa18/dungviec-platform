"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import {
  FileText,
  FileCheck2,
  Settings,
  UploadCloud,
  CheckCircle2,
  Eye,
  Trash2,
  LogOut,
  ExternalLink,
  AlertTriangle,
  Loader2,
  UserRound,
  RefreshCw,
  Star,
  IdCard,
  CalendarClock,
  Video,
  MapPin,
  Download,
  Undo2,
  Check,
  X,
  Pencil,
  Search,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { ImageUploadField } from "@/components/shared/image-upload-field";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { CandidateProfileTab } from "@/components/candidate/profile/candidate-profile-tab";
import {
  ALL_STATUSES,
  CANDIDATE_CAN_WITHDRAW,
  normalizeStatus,
  STATUS_META as RECRUITMENT_STATUS_META,
} from "@/lib/recruitment/status";
import { cn, matchesSearchQuery } from "@/lib/utils";
import type {
  AiEvaluationRecord,
  ApplicationRecord,
  CompanyRecord,
  CvProfileRecord,
  InterviewRecord,
  JobRecord,
} from "@/lib/db/types";

type EnrichedApplication = ApplicationRecord & {
  job: JobRecord | null;
  company: CompanyRecord | null;
  cv_profile: CvProfileRecord | null;
  ai_evaluation: AiEvaluationRecord | null;
  interviews?: InterviewRecord[];
};

const PIPELINE_STEPS = [
  { key: "pending", label: "Đã nộp hồ sơ" },
  { key: "reviewing", label: "Đang xem xét" },
  { key: "interviewing", label: "Mời phỏng vấn" },
  { key: "offered", label: "Đề nghị nhận việc" },
  { key: "accepted", label: "Trúng tuyển" },
];

export function CandidateAccountClient({
  defaultTab = "cv",
}: {
  defaultTab?: "info" | "cv" | "applications" | "profile";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    cvProfiles,
    candidateProfile,
    appliedJobIds,
    isLoading,
    refreshAuth,
    logout,
  } = useAuth();

  const rawTab = searchParams.get("tab");
  const normalizeTab = (
    raw: string | null | undefined
  ): "info" | "cv" | "applications" | "profile" => {
    if (raw === "interviews") return "applications";
    if (raw === "info" || raw === "cv" || raw === "applications" || raw === "profile") {
      return raw;
    }
    return defaultTab;
  };
  const [activeTab, setActiveTab] = useState<
    "info" | "cv" | "applications" | "profile"
  >(normalizeTab(rawTab));

  useEffect(() => {
    if (rawTab) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveTab(normalizeTab(rawTab));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawTab]);

  const [applications, setApplications] = useState<EnrichedApplication[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);

  const fetchCandidateApplications = useCallback(async () => {
    try {
      setLoadingApps(true);
      const res = await fetch("/api/applications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setApplications(
          Array.isArray(data.applications) ? data.applications : []
        );
      }
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    if (user && user.role === "candidate") {
      fetchCandidateApplications();
    } else if (!isLoading) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadingApps(false);
    }
  }, [user, isLoading, fetchCandidateApplications]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cvTitleInput, setCvTitleInput] = useState("");
  const [uploadingCv, setUploadingCv] = useState(false);
  const [previewCv, setPreviewCv] = useState<CvProfileRecord | null>(null);
  const [previewMode, setPreviewMode] = useState<"file" | "text">("file");
  const [expandedSkillsCvIds, setExpandedSkillsCvIds] = useState<Set<number>>(
    () => new Set()
  );
  const [renamingCv, setRenamingCv] = useState<{ id: number; title: string } | null>(null);
  const [confirmDeleteCv, setConfirmDeleteCv] = useState<CvProfileRecord | null>(null);

  const appliedCount = loadingApps ? appliedJobIds.length : applications.length;

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
    },
    maxSize: 5 * 1024 * 1024,
    onDropAccepted: (files) => setSelectedFile(files[0] ?? null),
    onDropRejected: (rejs) => {
      const code = rejs[0]?.errors?.[0]?.code;
      toast.error(
        code === "file-too-large"
          ? "Dung lượng CV tối đa 5 MB."
          : "Chỉ hỗ trợ tệp .pdf hoặc .docx."
      );
    },
  });

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFullName(user.full_name || "");
      setPhone(user.phone || "");
    }
  }, [user]);

  const [busyCvId, setBusyCvId] = useState<number | null>(null);
  const [busyAppId, setBusyAppId] = useState<number | null>(null);
  const [appQuery, setAppQuery] = useState("");
  const [appStatusFilter, setAppStatusFilter] = useState<string>("all");

  const filteredApplications = useMemo(() => {
    const q = appQuery.trim();
    return applications.filter((app) => {
      if (
        appStatusFilter !== "all" &&
        normalizeStatus(app.status) !== appStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return matchesSearchQuery(
        q,
        app.job?.title,
        app.company?.company_name,
        app.job?.location,
        app.cv_snapshot?.cv_title,
        app.cv_profile?.cv_title,
        app.cv_profile?.file_name
      );
    });
  }, [applications, appQuery, appStatusFilter]);
  const [busyInterviewId, setBusyInterviewId] = useState<number | null>(null);
  const [rescheduleModal, setRescheduleModal] = useState<{
    interviewId: number;
    mode: "reschedule_requested" | "declined";
  } | null>(null);
  const [rescheduleNote, setRescheduleNote] = useState("");

  async function handleWithdrawApplication(appId: number) {
    if (!window.confirm("Bạn có chắc chắn muốn rút hồ sơ ứng tuyển này?")) return;
    setBusyAppId(appId);
    try {
      const res = await fetch(`/api/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "withdraw" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Không thể rút hồ sơ ứng tuyển.");
        return;
      }
      toast.success(data.message || "Đã rút hồ sơ ứng tuyển.");
      await fetchCandidateApplications();
    } finally {
      setBusyAppId(null);
    }
  }

  async function handleInterviewResponse(
    interviewId: number,
    response: "accepted" | "reschedule_requested" | "declined",
    note?: string
  ) {
    setBusyInterviewId(interviewId);
    try {
      const res = await fetch(`/api/interviews/${interviewId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response,
          note: note?.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Không thể gửi phản hồi phỏng vấn.");
        return;
      }
      toast.success(data.message || "Đã gửi phản hồi phỏng vấn tới Nhà tuyển dụng.");
      setRescheduleModal(null);
      setRescheduleNote("");
      await fetchCandidateApplications();
    } finally {
      setBusyInterviewId(null);
    }
  }

  /** Tải CV lên -> đọc nội dung sạch & kỹ năng phục vụ chấm AI CV-JD. */
  async function uploadCvFile(file: File, title?: string): Promise<boolean> {
    if (!/\.(pdf|docx)$/i.test(file.name)) {
      toast.error("Chỉ hỗ trợ tệp .pdf hoặc .docx.");
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Dung lượng CV tối đa 5 MB.");
      return false;
    }
    setUploadingCv(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cv_title", title?.trim() || "");
      const res = await fetch("/api/cv-profiles", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể tải lên CV.");
        return false;
      }
      toast.success(data.message || "Đã lưu CV.");
      await refreshAuth();
      return true;
    } catch {
      toast.error("Lỗi kết nối khi tải lên CV.");
      return false;
    } finally {
      setUploadingCv(false);
    }
  }

  async function handleUploadRealCv(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      toast.error("Vui lòng chọn hoặc kéo thả tệp CV (.pdf hoặc .docx).");
      return;
    }
    const ok = await uploadCvFile(selectedFile, cvTitleInput);
    if (ok) {
      setSelectedFile(null);
      setCvTitleInput("");
    }
  }

  async function handleRenameCv(cvId: number) {
    if (!renamingCv || renamingCv.id !== cvId) return;
    const clean = renamingCv.title.trim();
    if (clean.length < 2) {
      toast.error("Tên hồ sơ CV cần tối thiểu 2 ký tự.");
      return;
    }
    setBusyCvId(cvId);
    try {
      const res = await fetch(`/api/cv-profiles/${cvId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv_title: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Không thể đổi tên CV.");
        return;
      }
      toast.success("Đã cập nhật tên hồ sơ CV.");
      setRenamingCv(null);
      await refreshAuth();
    } finally {
      setBusyCvId(null);
    }
  }

  async function handleSetDefault(cvId: number) {
    setBusyCvId(cvId);
    try {
      const res = await fetch(`/api/cv-profiles/${cvId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_default: true }),
      });
      if (res.ok) {
        toast.success("Đã đặt làm CV chính.");
        await refreshAuth();
      }
    } finally {
      setBusyCvId(null);
    }
  }

  async function handleReparse(cvId: number) {
    setBusyCvId(cvId);
    try {
      const res = await fetch(`/api/cv-profiles/${cvId}/reparse`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể đọc lại tệp CV.");
        return;
      }
      toast.success(data.message || "Đã đọc lại nội dung CV.");
      await refreshAuth();
    } finally {
      setBusyCvId(null);
    }
  }

  async function handleDeleteCv(cvId: number) {
    setBusyCvId(cvId);
    try {
      const res = await fetch(`/api/cv-profiles?id=${cvId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Không thể xóa CV.");
        return;
      }
      toast.success("Đã xóa hồ sơ CV.");
      setConfirmDeleteCv(null);
      await refreshAuth();
    } catch {
      toast.error("Lỗi khi xóa CV.");
    } finally {
      setBusyCvId(null);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error("Họ và tên phải có tối thiểu 2 ký tự.");
      return;
    }
    const cleanPhone = phone.replace(/[^\d+]/g, "");
    if (cleanPhone && !/^(\+84|0)\d{9,10}$/.test(cleanPhone)) {
      toast.error("Số điện thoại không hợp lệ.");
      return;
    }
    const trimmedPwd = newPassword.trim();
    if (trimmedPwd && trimmedPwd.length < 6) {
      toast.error("Mật khẩu mới phải có tối thiểu 6 ký tự.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: cleanPhone,
          new_password: trimmedPwd || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Cập nhật thất bại.");
        return;
      }
      setNewPassword("");
      await refreshAuth();
      toast.success("Đã cập nhật thông tin tài khoản thành công!");
    } finally {
      setSavingProfile(false);
    }
  }


  if (!isLoading && user && user.role !== "candidate") {
    return (
      <>
        <SiteHeader />
        <main className="min-h-[70vh] bg-[#F4F6FA] px-4 py-12">
          <div className="mx-auto max-w-md rounded-[18px] border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#FEF2F2] text-[#DC2626]">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-4 text-[20px] font-bold text-[#222222]">
              Khu vực dành cho Ứng viên
            </h1>
            <p className="mt-2 text-[13.5px] text-[#666666]">
              Bạn đang đăng nhập bằng tài khoản Nhà tuyển dụng nên không sử dụng trang hồ sơ Ứng viên.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button
                asChild
                className="rounded-full bg-[#306BD9] px-6 font-bold text-white hover:bg-[#2456B6]"
              >
                <Link href="/nha-tuyen-dung/tong-quan">
                  Về cổng tuyển dụng
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full px-6">
                <Link href="/">Về trang chủ</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!isLoading && !user) {
    return (
      <>
        <SiteHeader />
        <main className="min-h-[70vh] bg-[#F4F6FA] px-4 py-12">
          <div className="mx-auto max-w-md rounded-[18px] border border-[#E2E8F0] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-[#EBF2FF] text-[#306BD9]">
              <UserRound className="size-7" />
            </div>
            <h1 className="mt-4 text-[20px] font-bold text-[#222222]">
              Đăng nhập để quản lý hồ sơ của bạn
            </h1>
            <p className="mt-2 text-[13.5px] text-[#64748B]">
              Đăng nhập để cập nhật hồ sơ cá nhân, tải lên CV và theo dõi phản
              hồi từ Nhà tuyển dụng.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button
                asChild
                className="rounded-full bg-[#306BD9] px-6 font-bold text-white hover:bg-[#2456B6]"
              >
                <Link href="/dang-nhap?role=candidate&redirect=/ung-vien/tai-khoan">
                  Đăng nhập ngay
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full px-6">
                <Link href="/dang-ky?role=candidate">Đăng ký mới</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <SiteHeader />
        <main className="min-h-screen bg-[#F4F6FA] pb-24 pt-4 sm:pt-6 lg:pb-16">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[276px_minmax(0,1fr)] lg:gap-6">
              <Skeleton className="h-[340px] rounded-[16px]" />
              <div className="space-y-4">
                <Skeleton className="h-56 rounded-[16px]" />
                <Skeleton className="h-64 rounded-[16px]" />
              </div>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <SiteHeader />

      <main className="min-h-screen bg-[#F4F6FA] pb-24 pt-4 sm:pt-6 lg:pb-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[276px_minmax(0,1fr)] lg:gap-6">
            {/* Cột Trái: Thẻ Ứng viên & Menu điều hướng */}
            <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
              <div className="overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white shadow-2xs">
                <div className="bg-gradient-to-r from-[#1E4FBF] to-[#306BD9] p-4 text-white lg:p-5">
                  <div className="flex items-center gap-3.5">
                    <UserAvatar
                      src={user?.avatar_url}
                      name={user?.full_name}
                      className="size-11 border-2 border-white/80 lg:size-13"
                      fallbackClassName="bg-white/20 text-[16px] text-white backdrop-blur-xs lg:text-[18px]"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="inline-block rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                        Ứng viên
                      </span>
                      <h2 className="mt-1 truncate text-[15px] font-semibold lg:text-[15.5px]">
                        {user?.full_name}
                      </h2>
                      <p className="truncate text-[11.5px] text-white/85 lg:text-[12px]">
                        {user?.email}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Thống kê nhanh trên desktop */}
                <div className="hidden grid-cols-2 divide-x divide-[#EEF2F7] border-b border-[#EEF2F7] bg-[#F8FAFC] py-3 text-center lg:grid">
                  <div>
                    <p className="text-[16px] font-semibold text-[#306BD9] tabular-nums">
                      {cvProfiles.length}
                    </p>
                    <p className="text-[11px] text-[#64748B]">Hồ sơ CV</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-semibold text-[#111827] tabular-nums">
                      {appliedCount}
                    </p>
                    <p className="text-[11px] text-[#64748B]">Đã ứng tuyển</p>
                  </div>
                </div>

                {/* Thanh 4 tab gọn vừa khít trên mobile (không tràn ngang) */}
                <nav
                  className="grid grid-cols-4 gap-1 border-t border-[#EBEBEB] p-2 lg:hidden"
                  aria-label="Điều hướng tài khoản ứng viên"
                >
                  {[
                    { id: "info" as const, label: "Hồ sơ", icon: IdCard, badge: undefined as number | undefined },
                    { id: "cv" as const, label: "CV", icon: FileText, badge: cvProfiles.length },
                    { id: "applications" as const, label: "Ứng tuyển", icon: FileCheck2, badge: appliedCount },
                    { id: "profile" as const, label: "Tài khoản", icon: Settings, badge: undefined as number | undefined },
                  ].map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          router.replace(`/ung-vien/tai-khoan?tab=${item.id}`, {
                            scroll: false,
                          });
                        }}
                        className={cn(
                          "flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors",
                          active
                            ? "bg-[#EBF2FF] text-[#306BD9]"
                            : "bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]"
                        )}
                      >
                        <span className="relative inline-flex items-center">
                          <item.icon className="size-4" />
                          {item.badge !== undefined && item.badge > 0 && (
                            <span
                              className={cn(
                                "ml-1 rounded-full px-1.5 text-[9.5px] leading-4 font-semibold tabular-nums",
                                active
                                  ? "bg-[#306BD9] text-white"
                                  : "bg-[#E2E8F0] text-[#475569]"
                              )}
                            >
                              {item.badge}
                            </span>
                          )}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                {/* Menu 4 mục gọn 1 dòng trên desktop */}
                <nav className="hidden p-2 lg:block">
                  {[
                    {
                      id: "info" as const,
                      label: "Hồ sơ cá nhân",
                      icon: IdCard,
                      badge: undefined as number | undefined,
                    },
                    {
                      id: "cv" as const,
                      label: "Quản lý hồ sơ CV",
                      icon: FileText,
                      badge: cvProfiles.length,
                    },
                    {
                      id: "applications" as const,
                      label: "Việc làm đã ứng tuyển",
                      icon: FileCheck2,
                      badge: appliedCount,
                    },
                    {
                      id: "profile" as const,
                      label: "Cài đặt tài khoản",
                      icon: Settings,
                    },
                  ].map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <Button
                        key={item.id}
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setActiveTab(item.id);
                          router.replace(`/ung-vien/tai-khoan?tab=${item.id}`, {
                            scroll: false,
                          });
                        }}
                        className={`mb-0.5 flex h-10 w-full items-center justify-between rounded-[10px] px-3 text-left font-normal transition-colors ${
                          active
                            ? "bg-[#EBF2FF] font-medium text-[#306BD9] hover:bg-[#EBF2FF] hover:text-[#306BD9]"
                            : "text-[#334155] hover:bg-[#F5F7FA] hover:text-[#111827]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <item.icon
                            className={`size-4 shrink-0 ${
                              active ? "text-[#306BD9]" : "text-[#64748B]"
                            }`}
                          />
                          <span className="truncate text-[13px] font-medium">
                            {item.label}
                          </span>
                        </span>
                        {item.badge !== undefined && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                              active
                                ? "bg-[#306BD9] text-white"
                                : "bg-[#F1F5F9] text-[#475569]"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Button>
                    );
                  })}

                  <div className="my-2 border-t border-[#EEF2F7]" />

                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => logout()}
                    className="flex h-10 w-full items-center justify-start gap-2.5 rounded-[10px] px-3 text-left text-[13px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                  >
                    <LogOut className="size-4 shrink-0" />
                    <span>Đăng xuất</span>
                  </Button>
                </nav>
              </div>
            </aside>

            {/* Cột Phải: Nội dung chi tiết từng Tab */}
            <div className="min-w-0 space-y-5">
              {/* TAB 0: HỒ SƠ CÁ NHÂN (tự nhập và quản lý thủ công) */}
              {activeTab === "info" && user && (
                <CandidateProfileTab
                  user={{
                    full_name: user.full_name,
                    phone: user.phone,
                    email: user.email,
                    avatar_url: user.avatar_url,
                  }}
                  profile={candidateProfile}
                  cvProfiles={cvProfiles}
                  onRefresh={refreshAuth}
                  onChangeAvatar={() => {
                    setActiveTab("profile");
                    router.replace("/ung-vien/tai-khoan?tab=profile", {
                      scroll: false,
                    });
                  }}
                  onGoToCvTab={() => {
                    setActiveTab("cv");
                    router.replace("/ung-vien/tai-khoan?tab=cv", { scroll: false });
                  }}
                />
              )}

              {/* TAB 1: QUẢN LÝ HỒ SƠ CV */}
              {activeTab === "cv" && (
                <>
                  <section className="rounded-[16px] border border-[#E2E8F0] bg-white p-5 shadow-2xs sm:p-6">
                    <div className="border-b border-[#EEF2F7] pb-3.5">
                      <h1 className="text-[18px] font-semibold text-[#111827] sm:text-[20px]">
                        Tải lên CV của bạn
                      </h1>
                      <p className="mt-1 text-[13px] text-[#64748B]">
                        Hỗ trợ định dạng PDF hoặc Word (.docx), tối đa 5 MB để ứng tuyển nhanh vào các vị trí phù hợp.
                      </p>
                    </div>

                    <form
                      onSubmit={handleUploadRealCv}
                      className="mt-4 space-y-4"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="cv-title-input" className="text-[12.5px] font-medium text-[#334155]">
                          Tên hồ sơ CV (không bắt buộc)
                        </Label>
                        <Input
                          id="cv-title-input"
                          value={cvTitleInput}
                          onChange={(e) => setCvTitleInput(e.target.value)}
                          placeholder="VD: CV Backend Python 2026"
                          className="h-10 rounded-[10px]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[12.5px] font-medium text-[#334155]">
                          Chọn tệp CV từ máy tính *
                        </Label>
                        <div
                          {...getRootProps()}
                          className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                            isDragActive
                              ? "border-[#306BD9] bg-[#EBF2FF]/70"
                              : selectedFile
                                ? "border-[#93C5FD] bg-[#F5F9FF]"
                                : "border-[#CBD5E1] bg-[#FAFBFD] hover:border-[#306BD9] hover:bg-[#F5F9FF]"
                          }`}
                        >
                          <input {...getInputProps()} aria-label="Tải tệp CV" />
                          {selectedFile ? (
                            <div className="flex flex-wrap items-center justify-center gap-3 text-left">
                              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#EBF2FF] text-[#306BD9]">
                                <FileText className="size-5" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-semibold text-[#111827]">
                                  {selectedFile.name}
                                </p>
                                <p className="text-[12px] text-[#64748B]">
                                  {(selectedFile.size / 1024).toFixed(1)} KB · Bấm hoặc kéo tệp khác để thay thế
                                </p>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Bỏ chọn tệp CV"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedFile(null);
                                }}
                                className="rounded-full text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                              >
                                <X className="size-4" />
                              </Button>
                            </div>
                          ) : (
                            <>
                              <UploadCloud className="mx-auto size-8 text-[#306BD9]" />
                              <p className="mt-1.5 text-[13.5px] font-medium text-[#111827]">
                                Kéo thả tệp CV vào đây hoặc bấm để chọn từ máy
                              </p>
                              <p className="mt-0.5 text-[12px] text-[#64748B]">
                                Định dạng .pdf hoặc .docx · tối đa 5 MB
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          disabled={uploadingCv || !selectedFile}
                          className="h-9.5 rounded-full bg-[#306BD9] px-5 text-[13px] font-medium text-white hover:bg-[#2456B6]"
                        >
                          {uploadingCv ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              Đang tải CV lên...
                            </>
                          ) : (
                            <>
                              <UploadCloud className="size-4" />
                              Tải CV lên
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[15.5px] font-semibold text-[#111827]">
                        Hồ sơ CV của tôi ({cvProfiles.length})
                      </h2>
                      <Link
                        href="/viec-lam"
                        className="text-[12.5px] font-medium text-[#306BD9] hover:underline"
                      >
                        Tìm việc làm ngay &rarr;
                      </Link>
                    </div>

                    {cvProfiles.length === 0 ? (
                      <div className="rounded-[16px] border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                        <FileText className="mx-auto size-10 text-[#94A3B8]" />
                        <p className="mt-2 text-[14px] font-semibold text-[#334155]">
                          Bạn chưa tải lên hồ sơ CV nào
                        </p>
                        <p className="mt-1 text-[12.5px] text-[#64748B]">
                          Hãy tải lên tệp CV ở khung bên trên để ứng tuyển nhanh vào các vị trí yêu thích.
                        </p>
                      </div>
                    ) : (
                      cvProfiles.map((cv) => {
                        const isRenaming = renamingCv?.id === cv.id;
                        const hasReadError = !!cv.ocr_required || cv.parse_status === "failed";
                        const skills = cv.extracted_skills ?? [];
                        const isSkillsExpanded = expandedSkillsCvIds.has(cv.id);
                        const shownSkills = isSkillsExpanded ? skills : skills.slice(0, 6);
                        const hiddenSkillsCount = Math.max(0, skills.length - shownSkills.length);

                        return (
                          <article
                            key={cv.id}
                            className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 shadow-2xs transition-shadow hover:shadow-sm sm:p-5"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="flex min-w-0 flex-1 items-start gap-3">
                                <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-[#EBF2FF] text-[11px] font-semibold uppercase text-[#306BD9]">
                                  {cv.file_type || "PDF"}
                                </div>
                                <div className="min-w-0 flex-1">
                                  {isRenaming ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Input
                                        value={renamingCv.title}
                                        onChange={(e) =>
                                          setRenamingCv({ id: cv.id, title: e.target.value })
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") {
                                            e.preventDefault();
                                            void handleRenameCv(cv.id);
                                          } else if (e.key === "Escape") {
                                            setRenamingCv(null);
                                          }
                                        }}
                                        aria-label="Tên mới cho hồ sơ CV"
                                        className="h-8 max-w-xs rounded-lg text-[13px]"
                                        autoFocus
                                      />
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={busyCvId === cv.id}
                                        onClick={() => void handleRenameCv(cv.id)}
                                        className="h-8 rounded-lg bg-[#306BD9] px-3 text-[12px] font-medium text-white hover:bg-[#2456B6]"
                                      >
                                        <Check className="size-3.5" />
                                        Lưu
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setRenamingCv(null)}
                                        className="h-8 rounded-lg px-2.5 text-[12px] font-medium"
                                      >
                                        Hủy
                                      </Button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h3 className="text-[14.5px] font-semibold text-[#111827]">
                                        {cv.cv_title}
                                      </h3>
                                      {cv.is_default && (
                                        <Badge className="bg-[#DCFCE7] px-2 py-0.5 text-[10.5px] font-medium text-[#15803D]">
                                          CV chính
                                        </Badge>
                                      )}
                                      {hasReadError && (
                                        <Badge className="gap-1 bg-[#FEE2E2] px-2 py-0.5 text-[10.5px] font-medium text-[#B91C1C]">
                                          <AlertTriangle className="size-3" /> Chưa đọc rõ chữ
                                        </Badge>
                                      )}
                                    </div>
                                  )}

                                  <p className="mt-1 text-[12px] text-[#64748B]">
                                    <span className="font-medium text-[#334155]">{cv.file_name}</span>
                                    {cv.page_count ? ` · ${cv.page_count} trang` : ""}
                                    {cv.file_size_bytes
                                      ? ` · ${(cv.file_size_bytes / 1024).toFixed(1)} KB`
                                      : ""}
                                    {" · "}
                                    Cập nhật {new Date(cv.created_at).toLocaleDateString("vi-VN")}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    setPreviewMode(cv.file_type === "pdf" ? "file" : "text");
                                    setPreviewCv(cv);
                                  }}
                                  className="h-8 rounded-lg bg-[#306BD9] px-3 text-[12px] font-medium text-white hover:bg-[#2456B6]"
                                >
                                  <Eye className="size-3.5" />
                                  Xem CV
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setRenamingCv({ id: cv.id, title: cv.cv_title })
                                  }
                                  className="h-8 rounded-lg border-[#D9D9D9] px-2.5 text-[12px] font-medium text-[#334155]"
                                  aria-label={`Đổi tên ${cv.cv_title}`}
                                >
                                  <Pencil className="size-3.5" />
                                  Đổi tên
                                </Button>
                                {hasReadError && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={busyCvId === cv.id}
                                    onClick={() => handleReparse(cv.id)}
                                    className="h-8 rounded-lg border-[#FDE68A] bg-[#FFFBEB] px-2.5 text-[12px] font-medium text-[#B45309] hover:bg-[#FEF3C7]"
                                    aria-label={`Thử đọc lại ${cv.cv_title}`}
                                  >
                                    <RefreshCw
                                      className={`size-3.5 ${
                                        busyCvId === cv.id ? "animate-spin" : ""
                                      }`}
                                    />
                                    Thử đọc lại
                                  </Button>
                                )}
                                {!cv.is_default && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={busyCvId === cv.id}
                                    onClick={() => handleSetDefault(cv.id)}
                                    className="h-8 rounded-lg border-[#D9D9D9] px-2.5 text-[12px] font-medium text-[#334155]"
                                    aria-label={`Đặt ${cv.cv_title} làm CV chính`}
                                  >
                                    <Star className="size-3.5" />
                                    Đặt CV chính
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={busyCvId === cv.id}
                                  onClick={() => setConfirmDeleteCv(cv)}
                                  aria-label={`Xóa ${cv.cv_title}`}
                                  title="Xóa hồ sơ CV"
                                  className="h-8 rounded-lg border-[#FECACA] px-2.5 text-[12px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </div>

                            {hasReadError && (
                              <div className="mt-3 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] text-[#991B1B]">
                                Tệp CV hiện chưa đọc được rõ chữ (có thể là ảnh scan mờ). Bạn nên tải lại bản PDF/Word rõ nét để Nhà tuyển dụng dễ xem hơn.
                              </div>
                            )}

                            {skills.length > 0 && (
                              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F1F5F9] pt-3">
                                <span className="mr-0.5 text-[11.5px] font-medium text-[#64748B]">
                                  Kỹ năng nổi bật:
                                </span>
                                {shownSkills.map((skill) => (
                                  <Badge
                                    key={skill}
                                    variant="outline"
                                    className="border-[#DCE7FB] bg-[#F8FAFF] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8]"
                                  >
                                    {skill}
                                  </Badge>
                                ))}
                                {hiddenSkillsCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSkillsCvIds((prev) => {
                                        const next = new Set(prev);
                                        next.add(cv.id);
                                        return next;
                                      })
                                    }
                                    className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#475569] transition-colors hover:bg-[#E2E8F0]"
                                  >
                                    +{hiddenSkillsCount} kỹ năng khác
                                  </button>
                                )}
                                {isSkillsExpanded && skills.length > 6 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSkillsCvIds((prev) => {
                                        const next = new Set(prev);
                                        next.delete(cv.id);
                                        return next;
                                      })
                                    }
                                    className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#64748B] hover:text-[#334155]"
                                  >
                                    Thu gọn
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })
                    )}
                  </section>
                </>
              )}

              {/* TAB 2: VIỆC LÀM ĐÃ ỨNG TUYỂN */}
              {activeTab === "applications" && (
                <section className="space-y-4">
                  <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-5 shadow-2xs sm:p-6">
                    <h1 className="text-[19px] font-bold text-[#222222] sm:text-[21px]">
                      Việc làm đã ứng tuyển
                    </h1>
                    <p className="mt-0.5 text-[13px] text-[#666666]">
                      Theo dõi trạng thái xét duyệt hồ sơ và phản hồi từ Nhà tuyển dụng.
                    </p>
                  </div>

                  {loadingApps ? (
                    <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#666666]">
                      Đang tải danh sách công việc đã ứng tuyển...
                    </div>
                  ) : applications.length === 0 ? (
                    <div className="rounded-[16px] border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
                      <FileCheck2 className="mx-auto size-10 text-[#94A3B8]" />
                      <p className="mt-2 text-[15px] font-bold text-[#222222]">
                        Bạn chưa ứng tuyển công việc nào
                      </p>
                      <p className="mt-1 text-[13px] text-[#666666]">
                        Khám phá hàng ngàn cơ hội việc làm hấp dẫn và nộp hồ sơ
                        ngay hôm nay!
                      </p>
                      <Button
                        asChild
                        className="mt-4 rounded-full bg-[#306BD9] px-6 font-bold text-white"
                      >
                        <Link href="/viec-lam">Tìm việc làm ngay</Link>
                      </Button>
                    </div>
                  ) : (
                    <>
                      {/* Thanh tìm kiếm & lọc trạng thái đơn ứng tuyển */}
                      <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 shadow-2xs">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#94A3B8]" />
                            <Input
                              value={appQuery}
                              onChange={(e) => setAppQuery(e.target.value)}
                              placeholder="Tìm theo vị trí, công ty, tên CV..."
                              aria-label="Tìm việc làm đã ứng tuyển"
                              className="h-9 rounded-full border-[#E2E8F0] pl-9 text-[13px]"
                            />
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-[12.5px] text-[#64748B]">
                            <span>
                              Hiển thị{" "}
                              <strong className="text-[#222222]">
                                {filteredApplications.length}
                              </strong>{" "}
                              / {applications.length} hồ sơ
                            </span>
                            {(appQuery.trim() || appStatusFilter !== "all") && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setAppQuery("");
                                  setAppStatusFilter("all");
                                }}
                                className="h-7 rounded-full px-2.5 text-[12px] font-semibold text-[#306BD9] hover:bg-[#EBF2FF]"
                              >
                                <X className="size-3" />
                                Xóa lọc
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="xs"
                            variant={appStatusFilter === "all" ? "default" : "outline"}
                            onClick={() => setAppStatusFilter("all")}
                            className={
                              appStatusFilter === "all"
                                ? "h-7 rounded-full bg-[#306BD9] px-3 text-[12px] font-bold text-white hover:bg-[#2458BD]"
                                : "h-7 rounded-full border-[#E2E8F0] px-3 text-[12px] font-semibold text-[#555555]"
                            }
                          >
                            Tất cả ({applications.length})
                          </Button>
                          {ALL_STATUSES.map((st) => {
                            const count = applications.filter(
                              (a) => normalizeStatus(a.status) === st
                            ).length;
                            if (count === 0) return null;
                            const active = appStatusFilter === st;
                            return (
                              <Button
                                key={st}
                                type="button"
                                size="xs"
                                variant={active ? "default" : "outline"}
                                onClick={() => setAppStatusFilter(st)}
                                className={
                                  active
                                    ? "h-7 rounded-full bg-[#306BD9] px-3 text-[12px] font-bold text-white hover:bg-[#2458BD]"
                                    : "h-7 rounded-full border-[#E2E8F0] px-3 text-[12px] font-semibold text-[#555555]"
                                }
                              >
                                {RECRUITMENT_STATUS_META[st].candidateLabel} ({count})
                              </Button>
                            );
                          })}
                        </div>
                      </div>

                      {filteredApplications.length === 0 ? (
                        <div className="rounded-[16px] border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                          <p className="text-[14.5px] font-bold text-[#222222]">
                            Không tìm thấy hồ sơ ứng tuyển khớp bộ lọc
                          </p>
                          <p className="mt-1 text-[12.5px] text-[#666666]">
                            Thử nhập từ khóa khác hoặc đặt lại bộ lọc trạng thái.
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setAppQuery("");
                              setAppStatusFilter("all");
                            }}
                            className="mt-3 rounded-full border-[#CBD5E1] px-5 text-[12.5px] font-bold text-[#334155]"
                          >
                            Xóa bộ lọc
                          </Button>
                        </div>
                      ) : (
                        filteredApplications.map((app) => {
                      const normStatus = normalizeStatus(app.status);
                      const stMeta = RECRUITMENT_STATUS_META[normStatus];
                      const canWithdraw = CANDIDATE_CAN_WITHDRAW.includes(normStatus);
                      const interviews = app.interviews || [];

                      return (
                        <article
                          key={app.id}
                          className="rounded-[16px] border border-[#E2E8F0] bg-white p-5 shadow-2xs transition-shadow hover:shadow-md sm:p-6"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${stMeta.badge}`}
                                >
                                  {stMeta.candidateLabel}
                                </span>
                                <span className="text-[11.5px] text-[#64748B]">
                                  Ứng tuyển{" "}
                                  {new Date(app.applied_at).toLocaleDateString(
                                    "vi-VN"
                                  )}
                                </span>
                                {app.viewed_by_hr_at && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
                                    <Eye className="size-3" />
                                    Nhà tuyển dụng đã xem{" "}
                                    {new Date(app.viewed_by_hr_at).toLocaleDateString("vi-VN")}
                                  </span>
                                )}
                              </div>

                              <Link
                                href={`/viec-lam/${app.job?.slug || app.job_id}`}
                                className="mt-2 block text-[16.5px] font-semibold text-[#111827] hover:text-[#306BD9]"
                              >
                                {app.job?.title || "Vị trí tuyển dụng"}
                              </Link>
                              <p className="mt-0.5 text-[13px] text-[#475569]">
                                {app.company?.company_name || "Doanh nghiệp"} ·{" "}
                                {app.job?.location || "TP. Hồ Chí Minh"} ·{" "}
                                <span className="font-semibold text-[#15803D]">
                                  {app.job?.salary_range || "Thỏa thuận"}
                                </span>
                              </p>
                              <p className="mt-1 text-[12px] text-[#666666]">
                                CV đã nộp:{" "}
                                <strong>
                                  {app.cv_snapshot?.cv_title ||
                                    app.cv_profile?.cv_title ||
                                    app.cv_profile?.file_name ||
                                    "Hồ sơ CV"}
                                </strong>
                                {app.cv_profile?.file_url && (
                                  <>
                                    {" "}
                                    ·{" "}
                                    <a
                                      href={app.cv_profile.file_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-semibold text-[#306BD9] hover:underline"
                                    >
                                      Xem tệp CV
                                    </a>
                                  </>
                                )}
                              </p>
                            </div>

                            {canWithdraw && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyAppId === app.id}
                                onClick={() => handleWithdrawApplication(app.id)}
                                className="rounded-lg border-[#FECACA] text-[12px] font-bold text-[#DC2626] hover:bg-[#FEF2F2]"
                              >
                                <Undo2 className="size-3.5" />
                                Rút đơn
                              </Button>
                            )}
                          </div>

                          {normStatus !== "rejected" && normStatus !== "withdrawn" ? (
                            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                              {PIPELINE_STEPS.map((step, idx) => {
                                const passed = idx <= stMeta.step;
                                return (
                                  <div key={step.key} className="text-center">
                                    <div
                                      className={`mb-1.5 h-2 rounded-full ${
                                        passed ? "bg-[#306BD9]" : "bg-[#E2E8F0]"
                                      }`}
                                    />
                                    <span
                                      className={`inline-flex items-center gap-1 text-[11.5px] ${
                                        passed
                                          ? "font-bold text-[#306BD9]"
                                          : "font-medium text-[#94A3B8]"
                                      }`}
                                    >
                                      {passed && (
                                        <CheckCircle2 className="size-3.5" />
                                      )}
                                      {step.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : normStatus === "withdrawn" ? (
                            <div className="mt-4 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[12.5px] font-medium text-[#64748B]">
                              Bạn đã chủ động rút hồ sơ ứng tuyển cho vị trí này.
                            </div>
                          ) : (
                            <div className="mt-4 rounded-[10px] border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2 text-[12.5px] font-medium text-[#BE123C]">
                              Nhà tuyển dụng đã xem hồ sơ và hiện chưa thể sắp
                              xếp vị trí phù hợp trong đợt tuyển này
                              {app.rejection_reason ? ` (${app.rejection_reason})` : ""}.
                            </div>
                          )}

                          {/* Danh sách lịch phỏng vấn */}
                          {interviews.length > 0 && (
                            <div className="mt-4 space-y-2.5 border-t border-[#EBEBEB] pt-4">
                              <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#1E3A8A]">
                                <CalendarClock className="size-4 text-[#306BD9]" />
                                Lịch phỏng vấn từ Nhà tuyển dụng ({interviews.length})
                              </p>
                              {interviews.map((iv) => {
                                const canRespond = iv.status === "scheduled";
                                const locStr = iv.location ?? "";
                                const ivBadge =
                                  iv.status === "cancelled"
                                    ? {
                                        text: "Nhà tuyển dụng đã hủy lịch",
                                        cls: "bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]",
                                      }
                                    : iv.status === "completed"
                                      ? {
                                          text: "Đã hoàn thành",
                                          cls: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
                                        }
                                      : iv.candidate_response === "accepted"
                                        ? {
                                            text: "Đã xác nhận tham gia",
                                            cls: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
                                          }
                                        : iv.candidate_response === "reschedule_requested"
                                          ? {
                                              text: "Đã xin đổi lịch",
                                              cls: "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]",
                                            }
                                          : iv.candidate_response === "declined"
                                            ? {
                                                text: "Đã từ chối",
                                                cls: "bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]",
                                              }
                                            : {
                                                text: "Chờ bạn xác nhận",
                                                cls: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
                                              };

                                return (
                                  <div
                                    key={iv.id}
                                    className="rounded-[12px] border border-[#DCE7F9] bg-[#F8FAFF] p-3.5 text-[12.5px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold text-[#1E3A8A]">
                                          {new Date(iv.scheduled_at).toLocaleString("vi-VN", {
                                            dateStyle: "short",
                                            timeStyle: "short",
                                          })}
                                        </span>
                                        <span className="text-[#64748B]">
                                          ({iv.duration_min} phút)
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#306BD9] shadow-2xs">
                                          {iv.mode === "online" ? (
                                            <Video className="size-3" />
                                          ) : (
                                            <MapPin className="size-3" />
                                          )}
                                          {iv.mode === "online" ? "Trực tuyến" : "Trực tiếp"}
                                        </span>
                                        <span
                                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${ivBadge.cls}`}
                                        >
                                          {ivBadge.text}
                                        </span>
                                      </div>

                                      <a
                                        href={`/api/interviews/${iv.id}/ics`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-white px-2.5 py-1 text-[11.5px] font-bold text-[#306BD9] hover:bg-[#EFF6FF]"
                                      >
                                        <Download className="size-3" />
                                        Tải lịch (.ics)
                                      </a>
                                    </div>

                                    <p className="mt-1.5 text-[#334155]">
                                      <strong>
                                        {iv.mode === "online" ? "Link tham gia:" : "Địa điểm:"}
                                      </strong>{" "}
                                      {locStr.startsWith("http") ? (
                                        <a
                                          href={locStr}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="font-semibold text-[#306BD9] underline"
                                        >
                                          {locStr}
                                        </a>
                                      ) : (
                                        locStr || "—"
                                      )}
                                      {iv.interviewer && (
                                        <>
                                          {" "}
                                          · <strong>Người phỏng vấn:</strong> {iv.interviewer}
                                        </>
                                      )}
                                    </p>

                                    {iv.message && (
                                      <p className="mt-1 rounded-lg bg-white/80 px-2.5 py-1.5 text-[12px] text-[#475569]">
                                        <span className="font-medium">Lời nhắn từ nhà tuyển dụng:</span> {iv.message}
                                      </p>
                                    )}

                                    {iv.candidate_note && (
                                      <p className="mt-1 text-[11.5px] text-[#0369A1]">
                                        <strong>Ghi chú của bạn:</strong> {iv.candidate_note}
                                      </p>
                                    )}

                                    {canRespond && (
                                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={busyInterviewId === iv.id}
                                          onClick={() =>
                                            handleInterviewResponse(iv.id, "accepted")
                                          }
                                          className="h-8 rounded-lg bg-[#16A34A] px-3 text-[11.5px] font-bold text-white hover:bg-[#15803D]"
                                        >
                                          <Check className="size-3.5" />
                                          Xác nhận tham gia
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          disabled={busyInterviewId === iv.id}
                                          onClick={() => {
                                            setRescheduleNote(iv.candidate_note || "");
                                            setRescheduleModal({
                                              interviewId: iv.id,
                                              mode: "reschedule_requested",
                                            });
                                          }}
                                          className="h-8 rounded-lg border-[#BAE6FD] bg-white px-3 text-[11.5px] font-bold text-[#0369A1] hover:bg-[#F0F9FF]"
                                        >
                                          Xin đổi lịch
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          disabled={busyInterviewId === iv.id}
                                          onClick={() => {
                                            setRescheduleNote("");
                                            setRescheduleModal({
                                              interviewId: iv.id,
                                              mode: "declined",
                                            });
                                          }}
                                          className="h-8 rounded-lg border-[#FECACA] bg-white px-3 text-[11.5px] font-bold text-[#DC2626] hover:bg-[#FEF2F2]"
                                        >
                                          <X className="size-3.5" />
                                          Từ chối
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </article>
                      );
                    })
                      )}
                    </>
                  )}
                </section>
              )}

              {/* TAB 3: CÀI ĐẶT TÀI KHOẢN */}
              {activeTab === "profile" && (
                <section className="rounded-[16px] border border-[#E2E8F0] bg-white p-5 shadow-2xs sm:p-6">
                  <h1 className="text-[18px] font-semibold text-[#111827] sm:text-[20px]">
                    Cài đặt tài khoản
                  </h1>
                  <p className="mt-0.5 text-[13px] text-[#64748B]">
                    Thông tin họ tên và số điện thoại được đồng bộ trực tiếp với Hồ sơ cá nhân, và chỉ chia sẻ khi bạn nộp đơn ứng tuyển.
                  </p>

                  <div className="mt-5 max-w-xl">
                    <ImageUploadField
                      kind="avatar"
                      value={user?.avatar_url}
                      displayName={user?.full_name}
                      onUploaded={async () => {
                        await refreshAuth();
                      }}
                    />
                  </div>

                  <form
                    onSubmit={handleSaveProfile}
                    className="mt-5 max-w-xl space-y-4"
                  >
                    <div className="space-y-1.5">
                      <Label className="text-[12.5px] font-medium text-[#334155]">
                        Địa chỉ Email
                      </Label>
                      <Input
                        value={user?.email || ""}
                        disabled
                        className="h-10 rounded-[10px] bg-[#F1F5F9]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12.5px] font-medium text-[#334155]">
                        Họ và tên *
                      </Label>
                      <Input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="h-10 rounded-[10px]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12.5px] font-medium text-[#334155]">
                        Số điện thoại liên hệ
                      </Label>
                      <Input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0912 345 678"
                        className="h-10 rounded-[10px]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[12.5px] font-medium text-[#334155]">
                        Đổi mật khẩu mới (Để trống nếu giữ nguyên)
                      </Label>
                      <Input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className="h-10 rounded-[10px]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={savingProfile}
                      className="h-10 rounded-full bg-[#306BD9] px-6 text-[13px] font-medium text-white hover:bg-[#2456B6]"
                    >
                      {savingProfile ? "Đang lưu..." : "Lưu thay đổi"}
                    </Button>
                  </form>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Modal Xem trước CV — mặc định hiện bản gốc PDF sạch đẹp */}
      <Dialog
        open={!!previewCv}
        onOpenChange={(o) => !o && setPreviewCv(null)}
      >
        <DialogContent className="flex h-[88vh] max-h-[88vh] w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-[16px] p-0 sm:max-w-4xl">
          <DialogHeader className="shrink-0 border-b border-[#E2E8F0] bg-[#FAFBFD] px-5 py-3.5 pr-12 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <DialogTitle className="truncate text-[16px] font-semibold text-[#111827]">
                  {previewCv?.cv_title}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-[12px] text-[#64748B]">
                  {previewCv && (
                    <>
                      {previewCv.file_name}
                      {previewCv.page_count ? ` · ${previewCv.page_count} trang` : ""}
                      {previewCv.file_size_bytes
                        ? ` · ${(previewCv.file_size_bytes / 1024).toFixed(1)} KB`
                        : ""}
                    </>
                  )}
                </DialogDescription>
              </div>
              {previewCv?.file_type === "pdf" && (
                <div className="inline-flex rounded-full bg-[#EEF2F7] p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("file")}
                    className={cn(
                      "rounded-full px-3 py-1 font-medium transition-colors",
                      previewMode === "file"
                        ? "bg-white text-[#1E293B] shadow-2xs"
                        : "text-[#64748B] hover:text-[#1E293B]"
                    )}
                  >
                    Bản gốc PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("text")}
                    className={cn(
                      "rounded-full px-3 py-1 font-medium transition-colors",
                      previewMode === "text"
                        ? "bg-white text-[#1E293B] shadow-2xs"
                        : "text-[#64748B] hover:text-[#1E293B]"
                    )}
                  >
                    Văn bản trích xuất
                  </button>
                </div>
              )}
            </div>
          </DialogHeader>

          {previewCv && (
            <div className="min-h-0 flex-1 overflow-hidden bg-[#F1F5F9] p-3 sm:p-4">
              {previewMode === "file" && previewCv.file_type === "pdf" && previewCv.file_url ? (
                <iframe
                  key={`cand-cv-pdf-${previewCv.id}`}
                  src={`${previewCv.file_url}#toolbar=1&navpanes=0`}
                  title={previewCv.cv_title}
                  className="size-full rounded-xl border border-[#CBD5E1] bg-white shadow-2xs"
                />
              ) : (
                <div className="h-full space-y-3.5 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-5">
                  {previewCv.file_type !== "pdf" && (
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[12px] text-[#475569]">
                      Tệp Word (.docx) không hỗ trợ xem trực tiếp dạng khung tài liệu — bạn có thể xem nội dung bên dưới hoặc tải tệp về máy.
                    </div>
                  )}

                  {previewCv.extracted_skills && previewCv.extracted_skills.length > 0 && (
                    <div>
                      <p className="mb-2 text-[12px] font-semibold text-[#334155]">
                        Kỹ năng nổi bật ({previewCv.extracted_skills.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {previewCv.extracted_skills.map((s) => (
                          <Badge
                            key={s}
                            variant="outline"
                            className="border-[#DCE7FB] bg-[#F8FAFF] px-2.5 py-0.5 text-[11.5px] font-medium text-[#1D4ED8]"
                          >
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-[#F1F5F9] pt-3">
                    <p className="mb-2 text-[12px] font-semibold text-[#334155]">
                      Nội dung CV
                    </p>
                    <div className="whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
                      {previewCv.raw_text?.trim() || "Chưa có nội dung văn bản cho CV này."}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {previewCv && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#FAFBFD] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {previewCv.file_url && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-8.5 gap-1.5 rounded-full border-[#D9D9D9] bg-white px-3.5 text-[12px] font-medium text-[#334155]"
                  >
                    <a
                      href={`${previewCv.file_url}${previewCv.file_url.includes("?") ? "&" : "?"}download=1`}
                    >
                      <Download className="size-3.5 text-[#306BD9]" />
                      Tải CV
                    </a>
                  </Button>
                )}
                {previewCv.file_type === "pdf" && previewCv.file_url && (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-8.5 gap-1.5 rounded-full border-[#D9D9D9] bg-white px-3.5 text-[12px] font-medium text-[#334155]"
                  >
                    <a href={previewCv.file_url} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-3.5 text-[#306BD9]" />
                      Mở tab mới
                    </a>
                  </Button>
                )}
              </div>
              <Button
                type="button"
                onClick={() => setPreviewCv(null)}
                className="h-8.5 rounded-full bg-[#306BD9] px-5 text-[12.5px] font-medium text-white hover:bg-[#2456B6]"
              >
                Đóng
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal xác nhận xóa CV */}
      <Dialog
        open={!!confirmDeleteCv}
        onOpenChange={(o) => !o && setConfirmDeleteCv(null)}
      >
        <DialogContent className="rounded-[16px] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[17px] font-bold text-[#222222]">
              <Trash2 className="size-5 text-[#DC2626]" />
              Xóa hồ sơ CV?
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[#555555]">
              Bạn có chắc chắn muốn xóa <strong>{confirmDeleteCv?.cv_title}</strong>? Nếu CV này đã được dùng để ứng tuyển trước đó, hệ thống chỉ ẩn khỏi danh sách của bạn để bảo toàn hồ sơ cho Nhà tuyển dụng.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteCv(null)}
              className="h-9 rounded-full px-4 text-[13px] font-bold"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!confirmDeleteCv || busyCvId === confirmDeleteCv.id}
              onClick={() => confirmDeleteCv && void handleDeleteCv(confirmDeleteCv.id)}
              className="h-9 rounded-full px-5 text-[13px] font-bold"
            >
              {confirmDeleteCv && busyCvId === confirmDeleteCv.id && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              Xác nhận xóa
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!rescheduleModal}
        onOpenChange={(o) => !o && setRescheduleModal(null)}
      >
        <DialogContent className="rounded-[16px] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[17px] font-bold text-[#222222]">
              {rescheduleModal?.mode === "reschedule_requested"
                ? "Xin đổi lịch phỏng vấn"
                : "Từ chối lời mời phỏng vấn"}
            </DialogTitle>
            <DialogDescription className="text-[12.5px] text-[#666666]">
              {rescheduleModal?.mode === "reschedule_requested"
                ? "Nhập khung giờ bạn mong muốn để Nhà tuyển dụng sắp xếp lại."
                : "Nhập lý do ngắn gọn để Nhà tuyển dụng nắm thông tin (không bắt buộc)."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={rescheduleNote}
              onChange={(e) => setRescheduleNote(e.target.value)}
              placeholder={
                rescheduleModal?.mode === "reschedule_requested"
                  ? "VD: Tôi xin dời sang 14:00 thứ Sáu được không ạ?"
                  : "VD: Tôi đã nhận công việc khác, cảm ơn quý công ty."
              }
              className="h-10 rounded-[10px]"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleModal(null)}
                className="rounded-lg"
              >
                Hủy
              </Button>
              <Button
                type="button"
                disabled={
                  !rescheduleModal ||
                  busyInterviewId === rescheduleModal.interviewId ||
                  (rescheduleModal.mode === "reschedule_requested" &&
                    !rescheduleNote.trim())
                }
                onClick={() =>
                  rescheduleModal &&
                  handleInterviewResponse(
                    rescheduleModal.interviewId,
                    rescheduleModal.mode,
                    rescheduleNote
                  )
                }
                className="rounded-lg bg-[#306BD9] font-bold text-white hover:bg-[#2456B6]"
              >
                Gửi phản hồi
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <SiteFooter />
    </>
  );
}
