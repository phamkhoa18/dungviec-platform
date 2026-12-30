import { Suspense } from "react";
import { CandidateAccountClient } from "@/components/candidate/candidate-account-client";

export const metadata = {
  title: "Tài khoản Ứng viên — Đúng Việc",
};

export default function CandidateAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-12 text-center text-sm text-[#64748B]">
          Đang tải tài khoản ứng viên...
        </div>
      }
    >
      <CandidateAccountClient defaultTab="info" />
    </Suspense>
  );
}
