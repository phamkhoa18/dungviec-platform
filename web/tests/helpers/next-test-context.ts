/**
 * Môi trường kiểm thử cô lập cho Next.js 16 App Router:
 * - Luôn trỏ sang cơ sở dữ liệu kiểm thử riêng `dungviec_ai_recruitment_test` (không chạm dữ liệu thật).
 * - Cấp ngữ cảnh AsyncLocalStorage chuẩn của Next.js 16 cho `cookies()` để gọi trực tiếp Route Handlers.
 */
process.env.JWT_SECRET = "ci-test-verification-placeholder-2026";
process.env.MONGODB_DB_NAME =
  process.env.MONGODB_TEST_DB_NAME || "dungviec_ai_recruitment_test";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after } from "node:test";
import {
  COLLECTION_KEYS,
  ensureMongoIndexes,
  getMongoClient,
  getMongoDb,
  SYSTEM_COLLECTION,
} from "@/lib/db/mongo-client";
import {
  generateObjectId,
  hashPassword,
  signSessionToken,
  writeDb,
} from "@/lib/db/store";
import type { CompanyRecord, DatabaseDocument, UserRecord } from "@/lib/db/types";

const require = createRequire(import.meta.url);
const { workAsyncStorage } = require("next/dist/server/app-render/work-async-storage.external");
const { workUnitAsyncStorage } = require("next/dist/server/app-render/work-unit-async-storage.external");
const { RequestCookies, ResponseCookies } = require("next/dist/server/web/spec-extension/cookies");
const { RequestCookiesAdapter } = require("next/dist/server/web/spec-extension/adapters/request-cookies");

export async function withSession<T>(
  token: string | null,
  fn: () => Promise<T>,
  route = "/api/test"
): Promise<{ result: T; responseCookies: InstanceType<typeof ResponseCookies> }> {
  const reqHeaders = new Headers();
  if (token) {
    reqHeaders.set("cookie", `dv_token=${token}`);
  }
  const reqCookies = RequestCookiesAdapter.seal(new RequestCookies(reqHeaders));
  const resHeaders = new Headers();
  const mutableCookies = new ResponseCookies(resHeaders);
  if (token) {
    mutableCookies.set("dv_token", token);
  }

  const workStore = {
    route,
    page: route,
    isPrefetchRequest: false,
    renderOpts: {},
  };
  const workUnitStore = {
    type: "request",
    phase: "action",
    cookies: reqCookies,
    mutableCookies,
    userspaceMutableCookies: mutableCookies,
    headers: reqHeaders,
  };

  const result = await workAsyncStorage.run(workStore, () =>
    workUnitAsyncStorage.run(workUnitStore, fn)
  );
  return { result, responseCookies: mutableCookies };
}

export function makeTokenForUser(user: UserRecord): string {
  return signSessionToken({
    userId: user.id,
    userObjectId: user._id,
    email: user.email,
    role: user.role,
    fullName: user.full_name,
  });
}

export interface SeedActors {
  hrA: UserRecord;
  companyA: CompanyRecord;
  hrB: UserRecord;
  companyB: CompanyRecord;
  cand1: UserRecord;
  cand2: UserRecord;
  hrAToken: string;
  hrBToken: string;
  cand1Token: string;
  cand2Token: string;
}

export async function resetAndSeedTestDb(): Promise<SeedActors> {
  const db = await getMongoDb();
  for (const col of [...COLLECTION_KEYS, SYSTEM_COLLECTION]) {
    await db.collection(col).deleteMany({});
  }
  globalThis.__dungviecMongoIndexesReady = undefined;
  await ensureMongoIndexes(db);
  // Ngăn ensureMongoInitialized() tự nạp 219 bản ghi mẫu từ initial-db.json đè lên DB kiểm thử
  globalThis.__dungviecMongoInitPromise = Promise.resolve();

  const now = new Date().toISOString();
  const pw = hashPassword("MatKhau123!");

  const hrA: UserRecord = {
    _id: generateObjectId("671a00000000000000000001"),
    id: 1,
    email: "hra@dungviec-test.vn",
    password_hash: pw,
    full_name: "Trần Quản Trị HR A",
    phone: "0901111222",
    role: "hr",
    avatar_url: null,
    created_at: now,
    updated_at: now,
  };
  const hrB: UserRecord = {
    _id: generateObjectId("671a00000000000000000002"),
    id: 2,
    email: "hrb@dungviec-test.vn",
    password_hash: pw,
    full_name: "Lê Nhân Sự HR B",
    phone: "0902222333",
    role: "hr",
    avatar_url: null,
    created_at: now,
    updated_at: now,
  };
  const cand1: UserRecord = {
    _id: generateObjectId("671a00000000000000000003"),
    id: 3,
    email: "minhanh.test@company.vn",
    password_hash: pw,
    full_name: "Nguyễn Minh Anh",
    phone: "0903333444",
    role: "candidate",
    avatar_url: null,
    created_at: now,
    updated_at: now,
  };
  const cand2: UserRecord = {
    _id: generateObjectId("671a00000000000000000004"),
    id: 4,
    email: "hoangnam.test@company.vn",
    password_hash: pw,
    full_name: "Lê Hoàng Nam",
    phone: "0904444555",
    role: "candidate",
    avatar_url: null,
    created_at: now,
    updated_at: now,
  };

  const companyA: CompanyRecord = {
    _id: generateObjectId("671b00000000000000000001"),
    id: 1,
    hr_user_id: hrA.id,
    hr_object_id: hrA._id,
    company_name: "Công ty TNHH Công nghệ Đúng Việc A",
    name: "Công ty TNHH Công nghệ Đúng Việc A",
    tax_code: "0312345678",
    verified: true,
    slug: "cong-ty-dung-viec-a-1",
    logo_url: null,
    cover_url: null,
    website: "https://dungviec.vincode.xyz",
    industry: "Công nghệ thông tin",
    company_size: "50-150 nhân sự",
    address: "Số 1 Võ Văn Ngân, Thủ Đức, TP. Hồ Chí Minh",
    description: "Doanh nghiệp phát triển nền tảng tuyển dụng AI.",
    benefits: ["Bảo hiểm đầy đủ", "Thưởng dự án"],
    social_links: {},
    created_at: now,
    updated_at: now,
  };

  const companyB: CompanyRecord = {
    _id: generateObjectId("671b00000000000000000002"),
    id: 2,
    hr_user_id: hrB.id,
    hr_object_id: hrB._id,
    company_name: "Công ty Cổ phần Giải pháp Số B",
    name: "Công ty Cổ phần Giải pháp Số B",
    tax_code: "0109876543",
    verified: true,
    slug: "cong-ty-giai-phap-so-b-2",
    logo_url: null,
    cover_url: null,
    website: "https://example.org",
    industry: "Phần mềm",
    company_size: "20-50 nhân sự",
    address: "Quận Cầu Giấy, Hà Nội",
    description: "Công ty phần mềm độc lập dùng kiểm thử cô lập RBAC.",
    benefits: [],
    social_links: {},
    created_at: now,
    updated_at: now,
  };

  const emptyDoc: DatabaseDocument = {
    meta: {
      schema_version: 3,
      catalog_version: 6,
    },
    counters: {
      users: 4,
      companies: 2,
      jobs: 0,
      cv_profiles: 0,
      applications: 0,
      ai_evaluations: 0,
      candidate_profiles: 0,
      interviews: 0,
      application_notes: 0,
      notifications: 0,
      password_resets: 0,
    },
    users: [hrA, hrB, cand1, cand2],
    companies: [companyA, companyB],
    jobs: [],
    cv_profiles: [],
    applications: [],
    ai_evaluations: [],
    candidate_profiles: [],
    interviews: [],
    application_notes: [],
    notifications: [],
    password_resets: [],
  };

  await writeDb(emptyDoc);

  return {
    hrA,
    companyA,
    hrB,
    companyB,
    cand1,
    cand2,
    hrAToken: makeTokenForUser(hrA),
    hrBToken: makeTokenForUser(hrB),
    cand1Token: makeTokenForUser(cand1),
    cand2Token: makeTokenForUser(cand2),
  };
}

const CV_DIR = path.join(process.cwd(), "storage", "cvs");
const INITIAL_CV_FILES = fs.existsSync(CV_DIR) ? new Set(fs.readdirSync(CV_DIR)) : new Set<string>();

export async function closeTestMongo(): Promise<void> {
  try {
    if (fs.existsSync(CV_DIR)) {
      for (const f of fs.readdirSync(CV_DIR)) {
        if (!INITIAL_CV_FILES.has(f) && /^[0-9a-f]{16}_/.test(f)) {
          fs.unlinkSync(path.join(CV_DIR, f));
        }
      }
    }
  } catch {
    // ignore file cleanup error
  }
  try {
    const db = await getMongoDb();
    await db.dropDatabase();
  } catch {
    // ignore cleanup error
  }
  if (globalThis.__dungviecMongoClientPromise) {
    const client = await getMongoClient();
    await client.close();
    globalThis.__dungviecMongoClientPromise = undefined;
    globalThis.__dungviecMongoIndexesReady = undefined;
  }
}

after(async () => {
  await closeTestMongo();
});
