"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function buildPageTokens(current: number, totalPages: number): (number | "dots")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: (number | "dots")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) tokens.push("dots");
  for (let p = left; p <= right; p += 1) {
    tokens.push(p);
  }
  if (right < totalPages - 1) tokens.push("dots");
  tokens.push(totalPages);
  return tokens;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = "mục",
  compact = false,
  stacked = false,
  className,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  itemLabel?: string;
  compact?: boolean;
  stacked?: boolean;
  className?: string;
}) {
  if (totalPages <= 1 && totalItems <= pageSize) {
    return null;
  }

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  const tokens = buildPageTokens(safePage, safeTotalPages);

  return (
    <nav
      aria-label="Phân trang"
      className={cn(
        "flex flex-wrap gap-2 text-[12px] text-[#64748B]",
        stacked
          ? "flex-col items-center justify-center text-center"
          : "items-center justify-between",
        className
      )}
    >
      <p className="font-medium tabular-nums">
        {compact ? (
          <>
            <strong>
              {start}–{end}
            </strong>{" "}
            / {totalItems} {itemLabel}
          </>
        ) : (
          <>
            Hiển thị{" "}
            <strong className="text-[#111111]">
              {start}–{end}
            </strong>{" "}
            trong tổng <strong className="text-[#111111]">{totalItems}</strong>{" "}
            {itemLabel} · Trang{" "}
            <strong className="text-[#111111]">
              {safePage}/{safeTotalPages}
            </strong>
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Trang trước"
          className="h-7.5 w-7.5 rounded-lg border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-40"
        >
          <ChevronLeft className="size-3.5" />
        </Button>

        {!compact &&
          tokens.map((t, idx) =>
            t === "dots" ? (
              <span
                key={`dots-${idx}`}
                className="px-1 text-[11.5px] text-[#94A3B8]"
              >
                …
              </span>
            ) : (
              <Button
                key={t}
                type="button"
                variant={t === safePage ? "default" : "outline"}
                size="xs"
                onClick={() => onPageChange(t)}
                aria-current={t === safePage ? "page" : undefined}
                className={cn(
                  "h-7.5 min-w-7.5 rounded-lg px-2 text-[12px] font-bold tabular-nums",
                  t === safePage
                    ? "border-transparent bg-[#306BD9] text-white hover:bg-[#2458BD]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
                )}
              >
                {t}
              </Button>
            )
          )}

        {compact && (
          <span className="px-2 text-[11.5px] font-bold text-[#334155] tabular-nums">
            {safePage} / {safeTotalPages}
          </span>
        )}

        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Trang sau"
          className="h-7.5 w-7.5 rounded-lg border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-40"
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </nav>
  );
}
