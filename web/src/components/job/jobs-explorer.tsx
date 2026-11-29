"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { JobCard } from "@/components/job/job-card";
import { Mascot } from "@/components/shared/brand";
import { PaginationBar } from "@/components/shared/pagination-bar";
import {
  LocationPicker,
  type SingleLocationValue,
} from "@/components/shared/location-picker";
import { EMPLOYMENT_TYPES } from "@/lib/hr/job-presets";
import { matchesSearchQuery, removeVietnameseTones } from "@/lib/utils";
import { provinceKey } from "@/lib/services/location-types";
import { categories, type Job } from "@/lib/data";

const types = EMPLOYMENT_TYPES;
const levels = [
  "Không yêu cầu / Dưới 1 năm",
  "1 - 2 năm",
  "Từ 3 năm trở lên",
];

function matchesJobType(job: Job, selectedTypes: string[]): boolean {
  if (!selectedTypes.length) return true;
  const normType = removeVietnameseTones(job.type || "");
  const isJobRemote =
    normType.includes("remote") ||
    normType.includes("tu xa") ||
    provinceKey(job.location || "") === "remote";
  return selectedTypes.some((sel) => {
    if (sel === job.type) return true;
    const normSel = removeVietnameseTones(sel);
    if (normSel.includes("remote") && isJobRemote) return true;
    return normSel === normType;
  });
}

function matchesExperienceLevel(expStr: string, selectedLevels: string[]): boolean {
  if (!selectedLevels.length) return true;
  const s = removeVietnameseTones(expStr || "");
  const m = s.match(/(\d+(?:[.,]\d+)?)/);
  const rawNum = m ? Number(m[1].replace(",", ".")) : 0;
  const years = s.includes("thang") || s.includes("month") ? rawNum / 12 : rawNum;
  const isUnder1 =
    s.includes("khong") ||
    s.includes("duoi") ||
    s.includes("fresher") ||
    s.includes("thuc tap") ||
    s.includes("moi tot nghiep") ||
    years < 1;

  return selectedLevels.some((lv) => {
    if (lv === "Không yêu cầu / Dưới 1 năm" || lv === "Không yêu cầu") {
      return isUnder1;
    }
    if (lv === "1 - 2 năm") return !isUnder1 && years >= 1 && years < 3;
    if (lv === "Từ 3 năm trở lên") return years >= 3 || s.includes("senior");
    return false;
  });
}

function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/**
 * Trang tìm kiếm việc làm (UC-02): từ khóa + lọc địa điểm / ngành / hình thức / kinh nghiệm.
 */
export function JobsExplorer({ jobs }: { jobs: Job[] }) {
  const sp = useSearchParams();
  return (
    <JobsExplorerInner
      key={sp.toString()}
      jobs={jobs}
      initialQ={sp.get("q") ?? ""}
      initialCats={sp.get("nganh") ? [sp.get("nganh")!] : []}
      initialCity={sp.get("dia-diem") ?? ""}
      initialTypes={sp.get("hinh-thuc") ? [sp.get("hinh-thuc")!] : []}
      initialSort={sp.get("sap-xep") === "luong" ? "luong" : "moi"}
    />
  );
}

function JobsExplorerInner({
  jobs,
  initialQ,
  initialCats,
  initialCity,
  initialTypes,
  initialSort,
}: {
  jobs: Job[];
  initialQ: string;
  initialCats: string[];
  initialCity: string;
  initialTypes: string[];
  initialSort: string;
}) {
  const [q, setQ] = useState(initialQ);
  const [cats, setCats] = useState<string[]>(initialCats);
  const [city, setCity] = useState<string>(initialCity);
  const [tps, setTps] = useState<string[]>(initialTypes);
  const [lvs, setLvs] = useState<string[]>([]);
  const [sort, setSort] = useState(initialSort);

  const pickerValue: SingleLocationValue = useMemo(
    () => ({ city: city || "Toàn quốc" }),
    [city]
  );

  const list = useMemo(() => {
    const cityKw = provinceKey(city);

    let r = jobs.filter((j) => {
      const matchKeyword = matchesSearchQuery(
        q,
        j.title,
        j.companyName,
        j.location,
        j.city,
        j.companyField,
        j.salary,
        j.requiredSkills,
        j.tags
      );

      const isJobRemote =
        provinceKey(j.city) === "remote" ||
        provinceKey(j.location).includes("remote") ||
        removeVietnameseTones(j.type || "").includes("remote") ||
        removeVietnameseTones(j.type || "").includes("tu xa");

      const matchCity =
        !cityKw ||
        (cityKw === "remote"
          ? isJobRemote
          : provinceKey(j.city) === cityKw ||
            provinceKey(j.location).includes(cityKw) ||
            j.location
              .split(",")
              .some((part) => provinceKey(part) === cityKw));

      return (
        matchKeyword &&
        matchCity &&
        (!cats.length || cats.includes(j.category)) &&
        matchesJobType(j, tps) &&
        matchesExperienceLevel(j.level, lvs)
      );
    });
    if (sort === "luong") r = [...r].sort((a, b) => b.salaryMax - a.salaryMax);
    return r;
  }, [jobs, q, city, cats, tps, lvs, sort]);

  const JOBS_PAGE_SIZE = 12;
  const filterSignature = `${q}|${city}|${cats.join(",")}|${tps.join(",")}|${lvs.join(",")}|${sort}`;
  const [pageState, setPageState] = useState({ sig: filterSignature, page: 1 });
  const totalPages = Math.max(1, Math.ceil(list.length / JOBS_PAGE_SIZE));
  const currentPage =
    pageState.sig === filterSignature
      ? Math.min(pageState.page, totalPages)
      : 1;
  const pagedJobs = useMemo(
    () =>
      list.slice(
        (currentPage - 1) * JOBS_PAGE_SIZE,
        currentPage * JOBS_PAGE_SIZE
      ),
    [list, currentPage]
  );

  const active = cats.length + (city ? 1 : 0) + tps.length + lvs.length;

  const reset = () => {
    setCats([]);
    setCity("");
    setTps([]);
    setLvs([]);
    setQ("");
  };

  const Filters = (
    <div className="space-y-5">
      {[
        {
          title: "Nhóm ngành",
          items: categories.map((c) => [c.slug, c.name] as const),
          val: cats,
          set: setCats,
        },
        {
          title: "Hình thức làm việc",
          items: types.map((t) => [t, t] as const),
          val: tps,
          set: setTps,
        },
        {
          title: "Kinh nghiệm",
          items: levels.map((t) => [t, t] as const),
          val: lvs,
          set: setLvs,
        },
      ].map((g, i) => (
        <fieldset
          key={g.title}
          className={i === 0 ? "" : "border-t border-[#EBEBEB] pt-4"}
        >
          <legend className="mb-2 text-[14px] font-bold text-[#222222]">
            {g.title}
          </legend>
          <div className="space-y-2">
            {g.items.map(([v, l]) => (
              <div key={v} className="flex items-center gap-2">
                <Checkbox
                  id={`${g.title}-${v}`}
                  checked={g.val.includes(v)}
                  onCheckedChange={() => g.set(toggle(g.val, v))}
                />
                <Label
                  htmlFor={`${g.title}-${v}`}
                  className="cursor-pointer text-[13.5px] font-normal text-[#444444]"
                >
                  {l}
                </Label>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      {active > 0 && (
        <Button
          type="button"
          variant="outline"
          onClick={reset}
          className="h-9 w-full rounded-lg border-[#306BD9] text-[13px] font-bold text-[#306BD9] hover:bg-[#F2F6FC] hover:text-[#306BD9]"
        >
          Xoá toàn bộ bộ lọc
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden h-fit rounded-xl bg-white p-4 shadow-[0_1px_4px_rgba(0,0,0,0.05)] md:sticky md:top-20 md:block">
          {Filters}
        </aside>

        <div className="min-w-0">
          {/* Thanh tìm kiếm, chọn địa điểm & sắp xếp */}
          <div className="mb-3 flex flex-col gap-2 rounded-xl bg-white p-3 shadow-[0_1px_4px_rgba(0,0,0,0.05)] sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C8C8C]" />
              <Input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm theo vị trí, kỹ năng hoặc công ty..."
                className="h-10 rounded-lg border-[#D9D9D9] bg-white pl-10 pr-4 text-[14px] text-[#222222] shadow-none placeholder:text-[#8C8C8C] focus-visible:border-[#306BD9] focus-visible:ring-0"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <LocationPicker
                value={pickerValue}
                onChange={(val) =>
                  setCity(val.city === "Toàn quốc" ? "" : val.city)
                }
                placeholder="Toàn quốc"
                triggerClassName="flex-1 sm:flex-initial"
              />

              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline" className="h-10 rounded-lg bg-white md:hidden">
                    <SlidersHorizontal className="size-4" />
                    Bộ lọc{active > 0 && ` (${active})`}
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[85vw] max-w-80 overflow-y-auto p-5">
                  <SheetHeader className="p-0 pb-4">
                    <SheetTitle>Bộ lọc tìm việc</SheetTitle>
                  </SheetHeader>
                  {Filters}
                </SheetContent>
              </Sheet>

              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger className="h-10 w-full rounded-lg border-[#D9D9D9] bg-white text-[13.5px] sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="moi">Tin mới nhất</SelectItem>
                  <SelectItem value="luong">Lương cao nhất</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Số lượng kết quả & tag đang lọc */}
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[13.5px]">
            <span className="text-[#666666]">
              Tìm thấy <strong className="text-[#222222]">{list.length}</strong> tin tuyển dụng
            </span>
            {city && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setCity("")}
                className="h-auto gap-1 rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#306BD9] hover:bg-[#DBEAFE] hover:text-[#306BD9]"
              >
                <MapPin className="size-3" />
                {city}
                <X className="size-3" />
              </Button>
            )}
            {cats.map((c) => (
              <Button
                key={c}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setCats(toggle(cats, c))}
                className="h-auto gap-1 rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#306BD9] hover:bg-[#DBEAFE] hover:text-[#306BD9]"
              >
                {categories.find((x) => x.slug === c)?.name}
                <X className="size-3" />
              </Button>
            ))}
            {tps.map((t) => (
              <Button
                key={t}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setTps(toggle(tps, t))}
                className="h-auto gap-1 rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#306BD9] hover:bg-[#DBEAFE] hover:text-[#306BD9]"
              >
                {t}
                <X className="size-3" />
              </Button>
            ))}
            {lvs.map((lv) => (
              <Button
                key={lv}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setLvs(toggle(lvs, lv))}
                className="h-auto gap-1 rounded-full bg-[#EBF2FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#306BD9] hover:bg-[#DBEAFE] hover:text-[#306BD9]"
              >
                {lv}
                <X className="size-3" />
              </Button>
            ))}
            {(q.trim() ||
              city ||
              cats.length > 0 ||
              tps.length > 0 ||
              lvs.length > 0) && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={reset}
                className="h-auto rounded-full px-2 py-0.5 text-[12px] font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#222222]"
              >
                Xoá lọc
              </Button>
            )}
          </div>

          {list.length ? (
            <>
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                {pagedJobs.map((j) => (
                  <JobCard key={j.slug} job={j} />
                ))}
              </div>
              {totalPages > 1 && (
                <div className="mt-5 rounded-xl bg-white px-4 py-3 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
                  <PaginationBar
                    page={currentPage}
                    totalPages={totalPages}
                    totalItems={list.length}
                    pageSize={JOBS_PAGE_SIZE}
                    onPageChange={(nextPage) => {
                      setPageState({ sig: filterSignature, page: nextPage });
                      if (typeof window !== "undefined") {
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                    }}
                    itemLabel="tin tuyển dụng"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="grid place-items-center rounded-xl bg-white py-14 text-center shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
              <Mascot pose="search" className="w-36" />
              <p className="mt-3 text-[16px] font-bold text-[#222222]">
                Chưa tìm thấy tin tuyển dụng phù hợp
              </p>
              <p className="mt-1 text-[13.5px] text-[#8C8C8C]">
                Bạn hãy thử xóa bớt bộ lọc hoặc nhập từ khóa ngắn gọn hơn nhé.
              </p>
              <Button
                type="button"
                onClick={reset}
                className="mt-4 h-10 rounded-lg bg-[#306BD9] px-5 text-[14px] font-bold text-white hover:bg-[#2458BD]"
              >
                Xoá bộ lọc
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
