import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/db/server-auth";
import {
  generateObjectId,
  readDb,
  slugifyVietnamese,
  writeDb,
  type CompanyRecord,
} from "@/lib/db/store";
import { deleteMediaByUrl, validateMediaUrl } from "@/lib/files/media-storage";
import { publicCompany } from "@/lib/hr/hr-server";

const URL_RE = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i;
const strList = (v: unknown, max = 12) =>
  Array.isArray(v) ? v.map((x) => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, max) : undefined;

export async function GET() {
  const db = await readDb();
  const sessionCtx = await getSessionUser();
  const myCompany =
    sessionCtx?.user.role === "hr"
      ? db.companies.find((c) => c.hr_user_id === sessionCtx.user.id) || null
      : null;

  return NextResponse.json({
    companies: db.companies.map((c) => publicCompany(c)),
    myCompany,
  });
}

export async function PUT(req: Request) {
  const sessionCtx = await getSessionUser();
  if (!sessionCtx || sessionCtx.user.role !== "hr") {
    return NextResponse.json(
      {
        error:
          "QT-05: Chỉ tài khoản Nhà tuyển dụng (HR) mới có quyền cập nhật hồ sơ doanh nghiệp.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const companyName = String(body.company_name || body.name || "").trim();
    const address = String(body.address || "").trim();
    const website = String(body.website || "").trim() || null;
    const logoProvided = "logo_url" in body;
    const logoCheck = logoProvided ? validateMediaUrl(body.logo_url) : ({ ok: true, value: undefined } as const);
    if (!logoCheck.ok) {
      return NextResponse.json({ error: logoCheck.error }, { status: 400 });
    }
    const coverProvided = "cover_url" in body;
    const coverCheck = coverProvided ? validateMediaUrl(body.cover_url) : ({ ok: true, value: undefined } as const);
    if (!coverCheck.ok) {
      return NextResponse.json({ error: coverCheck.error }, { status: 400 });
    }

    const description = String(body.description || "").trim() || null;
    const industry = String(body.industry || "").trim() || null;
    const companySize = String(body.company_size || "").trim() || null;

    if (website && !URL_RE.test(website)) {
      return NextResponse.json(
        { error: "Website không hợp lệ (cần bắt đầu bằng http:// hoặc https://)." },
        { status: 400 }
      );
    }
    const benefits = strList(body.benefits);
    const social =
      body.social_links && typeof body.social_links === "object"
        ? {
            facebook: String(body.social_links.facebook || "").trim() || null,
            linkedin: String(body.social_links.linkedin || "").trim() || null,
          }
        : undefined;
    if (social?.facebook && !URL_RE.test(social.facebook)) {
      return NextResponse.json(
        { error: "Liên kết Facebook không hợp lệ (cần bắt đầu bằng http:// hoặc https://)." },
        { status: 400 }
      );
    }
    if (social?.linkedin && !URL_RE.test(social.linkedin)) {
      return NextResponse.json(
        { error: "Liên kết LinkedIn không hợp lệ (cần bắt đầu bằng http:// hoặc https://)." },
        { status: 400 }
      );
    }

    const db = await readDb();
    const now = new Date().toISOString();
    let company = db.companies.find(
      (c) => c.hr_user_id === sessionCtx.user.id
    );

    if (!company || !company.verified) {
      if (companyName.length < 2) {
        return NextResponse.json(
          { error: "Tên công ty không được để trống." },
          { status: 400 }
        );
      }
      if (address.length < 2) {
        return NextResponse.json(
          { error: "Địa chỉ công ty không được để trống." },
          { status: 400 }
        );
      }
    }

    if (!company) {
      const nextId = (db.counters.companies || db.companies.length) + 1;
      company = {
        _id: generateObjectId(),
        id: nextId,
        hr_user_id: sessionCtx.user.id,
        hr_object_id: sessionCtx.user._id,
        company_name: companyName,
        name: companyName,
        logo_url: logoCheck.value ?? null,
        website,
        address,
        description,
        industry,
        company_size: companySize,
        verified: false,
        slug: `${slugifyVietnamese(companyName)}-${nextId}`,
        cover_url: coverCheck.value ?? null,
        benefits: benefits ?? [],
        social_links: social ?? {},
        created_at: now,
        updated_at: now,
      } satisfies CompanyRecord;
      db.counters.companies = nextId;
      db.companies.push(company);
    } else {
      // Công ty đã xác thực bằng MST: tên và địa chỉ lấy từ dữ liệu Tổng cục Thuế, không cho sửa tay.
      if (!company.verified) {
        company.company_name = companyName;
        company.name = companyName;
        company.address = address;
      }
      const prevLogo = company.logo_url;
      const prevCover = company.cover_url;
      company.website = website;
      company.industry = industry;
      company.company_size = companySize;
      if (logoProvided) company.logo_url = logoCheck.value ?? null;
      company.description = description;
      if (coverProvided) company.cover_url = coverCheck.value ?? null;
      if (benefits !== undefined) company.benefits = benefits;
      if (social !== undefined) company.social_links = social;
      if (!company.slug) company.slug = `${slugifyVietnamese(company.company_name)}-${company.id}`;
      company.updated_at = now;

      await writeDb(db);
      if (logoProvided && prevLogo && prevLogo !== company.logo_url) {
        deleteMediaByUrl(prevLogo);
      }
      if (coverProvided && prevCover && prevCover !== company.cover_url) {
        deleteMediaByUrl(prevCover);
      }
      return NextResponse.json({
        status: "ok",
        message: "Đã cập nhật hồ sơ doanh nghiệp thành công!",
        company,
      });
    }

    await writeDb(db);
    return NextResponse.json({
      status: "ok",
      message: "Đã cập nhật hồ sơ doanh nghiệp thành công!",
      company,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật công ty." },
      { status: 500 }
    );
  }
}
