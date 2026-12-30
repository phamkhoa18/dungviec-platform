/**
 * Tầng lưu trữ Cơ sở dữ liệu 100% MongoDB thật (`dungviec_ai_recruitment` — Chuẩn Báo cáo số 2 & 3):
 * - Đọc/ghi trực tiếp tới các MongoDB Collections (`users`, `companies`, `jobs`, `cv_profiles`,
 *   `applications`, `ai_evaluations` cùng các collection mở rộng).
 * - Khi DB mới trống hoàn toàn, tự động nạp dữ liệu khởi tạo từ `/database/mongodb_collections.json`
 *   (hoặc seed mặc định) và tạo đầy đủ Index chuẩn.
 * - Đảm bảo toàn vẹn khóa chính (`id` + `_id` BSON ObjectId), khóa ngoại và các quy tắc `QT-01` → `QT-07`.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { AnyBulkWriteOperation, Document } from "mongodb";
import { CATALOG_VERSION, importStaticCatalog } from "@/lib/jobs/static-catalog";
import { normalizeStatus } from "@/lib/recruitment/status";
import {
  COLLECTION_KEYS,
  ensureMongoIndexes,
  fromMongoDoc,
  getMongoDb,
  MONGODB_DB_NAME,
  MONGODB_URI,
  SYSTEM_COLLECTION,
  toBsonId,
  toMongoDoc,
  type CollectionKey,
} from "./mongo-client";
import type {
  AiEvaluationRecord,
  ApplicationNoteRecord,
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfileRecord,
  InterviewRecord,
  NotificationRecord,
  CompanyRecord,
  CvProfileRecord,
  DatabaseDocument,
  JobRecord,
  JobStatus,
  PasswordResetRecord,
  UserRecord,
  UserRole,
} from "./types";

const DB_DIR = path.resolve(process.cwd(), "..", "database");
const SEED_JSON_FILE = path.join(DB_DIR, "mongodb_collections.json");
/**
 * Khóa ký phiên đăng nhập và băm OTP. Bắt buộc cấu hình JWT_SECRET ở môi trường production;
 * ở môi trường phát triển nếu thiếu thì sinh khóa ngẫu nhiên theo tiến trình (phiên cũ sẽ mất khi khởi động lại).
 */
let cachedSessionSecret: string | null = null;
function getSessionSecret(): string {
  if (cachedSessionSecret) return cachedSessionSecret;
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    cachedSessionSecret = fromEnv;
    return fromEnv;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Thiếu biến môi trường JWT_SECRET (tối thiểu 16 ký tự).");
  }
  console.warn("[auth] JWT_SECRET chưa được cấu hình; dùng khóa ngẫu nhiên tạm thời cho môi trường phát triển.");
  cachedSessionSecret = crypto.randomBytes(32).toString("hex");
  return cachedSessionSecret;
}

export { MONGODB_DB_NAME, MONGODB_URI };

export function generateObjectId(seedHex?: string): string {
  if (seedHex && /^[0-9a-f]{24}$/i.test(seedHex)) {
    return seedHex.toLowerCase();
  }
  return crypto.randomBytes(12).toString("hex");
}

export function hashPassword(plainPassword: string): string {
  const salt = "dv_bcrypt_salt_2026";
  const derived = crypto
    .scryptSync(plainPassword, salt, 32)
    .toString("hex");
  return `$2b$10$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const computed = hashPassword(plainPassword);
  return computed === storedHash;
}

/** Băm một chiều bằng HMAC-SHA256 cho OTP/token xác minh (dùng timingSafeEqual khi đối chiếu). */
export function hashVerificationSecret(value: string, scope = ""): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${scope}:${value}`)
    .digest("hex");
}

export function verifyVerificationSecret(
  plainValue: string,
  expectedHashHex: string | null | undefined,
  scope = ""
): boolean {
  if (!plainValue || !expectedHashHex) return false;
  const computedHex = hashVerificationSecret(plainValue, scope);
  const a = Buffer.from(computedHex, "hex");
  const b = Buffer.from(expectedHashHex, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface SessionPayload {
  userId: number;
  userObjectId: string;
  email: string;
  role: UserRole;
  fullName: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 ngày
  };
  const dataB64 = Buffer.from(JSON.stringify(fullPayload), "utf-8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(dataB64)
    .digest("base64url");
  return `${dataB64}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [dataB64, sig] = token.split(".");
  if (!dataB64 || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(dataB64)
    .digest();
  const givenSig = Buffer.from(sig, "base64url");
  // So sánh thời gian hằng để tránh tấn công dò chữ ký theo thời gian phản hồi
  if (
    givenSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(givenSig, expectedSig)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(dataB64, "base64url").toString("utf-8")
    ) as SessionPayload;
    if (parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function slugifyVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildInitialDatabase(): DatabaseDocument {
  const now = "2026-10-23T08:00:00.000Z";
  const defaultPwdHash = hashPassword("123456");

  // ---------------------------------------------------------------------------
  // BẢNG 1: users (Ứng viên & Nhà tuyển dụng)
  // ---------------------------------------------------------------------------
  const users: UserRecord[] = [
    {
      _id: "671900010000000000000001",
      id: 1,
      email: "hr@fptsoftware.com",
      password_hash: defaultPwdHash,
      full_name: "Trần Thu Hà",
      phone: "0909123456",
      role: "hr",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900010000000000000002",
      id: 2,
      email: "hr@momo.vn",
      password_hash: defaultPwdHash,
      full_name: "Lê Quốc Khánh",
      phone: "0908223344",
      role: "hr",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900010000000000000003",
      id: 3,
      email: "minhanh.dev@gmail.com",
      password_hash: defaultPwdHash,
      full_name: "Nguyễn Minh Anh",
      phone: "0912345678",
      role: "candidate",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900010000000000000004",
      id: 4,
      email: "hoangnam.da@gmail.com",
      password_hash: defaultPwdHash,
      full_name: "Lê Hoàng Nam",
      phone: "0987654321",
      role: "candidate",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900010000000000000005",
      id: 5,
      email: "quocbao.civil@gmail.com",
      password_hash: defaultPwdHash,
      full_name: "Trần Quốc Bảo",
      phone: "0933445566",
      role: "candidate",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900010000000000000006",
      id: 6,
      email: "thaovy.fe@gmail.com",
      password_hash: defaultPwdHash,
      full_name: "Phạm Thảo Vy",
      phone: "0977889900",
      role: "candidate",
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
  ];

  // ---------------------------------------------------------------------------
  // BẢNG 2: companies (Hồ sơ doanh nghiệp của HR)
  // ---------------------------------------------------------------------------
  const companies: CompanyRecord[] = [
    {
      _id: "671900020000000000000001",
      id: 1,
      hr_user_id: 1,
      hr_object_id: "671900010000000000000001",
      company_name: "CÔNG TY TNHH PHẦN MỀM FPT",
      name: "CÔNG TY TNHH PHẦN MỀM FPT",
      tax_code: "0101601092",
      verified: true,
      logo_url: "/logos/fpt.svg",
      website: "https://fptsoftware.com",
      address: "Tòa nhà FPT Cầu Giấy, phố Duy Tân, Phường Cầu Giấy, TP Hà Nội",
      description:
        "Công ty thành viên thuộc Tập đoàn FPT, chuyên phát triển phần mềm, chuyển đổi số và giải pháp Trí tuệ nhân tạo (AI/Cloud) với hơn 30.000 kỹ sư công nghệ.",
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900020000000000000002",
      id: 2,
      hr_user_id: 2,
      hr_object_id: "671900010000000000000002",
      company_name: "CÔNG TY CỔ PHẦN DỊCH VỤ DI ĐỘNG TRỰC TUYẾN",
      name: "CÔNG TY CỔ PHẦN DỊCH VỤ DI ĐỘNG TRỰC TUYẾN",
      tax_code: "0305289153",
      verified: true,
      logo_url: "/logos/momo.png",
      website: "https://momo.vn",
      address: "Tầng 6, Toà nhà Phú Mỹ Hưng, số 8 đường Hoàng Văn Thái, Phường Tân Mỹ, TP Hồ Chí Minh",
      description:
        "Đơn vị chủ quản siêu ứng dụng tài chính số MoMo phục vụ hơn 31 triệu người dùng cá nhân và đối tác doanh nghiệp tại Việt Nam.",
      created_at: now,
      updated_at: now,
    },
  ];

  // ---------------------------------------------------------------------------
  // BẢNG 3: jobs (Tin tuyển dụng)
  // ---------------------------------------------------------------------------
  const jobs: JobRecord[] = [
    {
      _id: "671900030000000000000001",
      id: 1,
      slug: "python-backend-developer-fastapi-ai-fpt",
      company_id: 1,
      company_object_id: "671900020000000000000001",
      hr_user_id: 1,
      title: "Python Backend Developer (FastAPI / AI Microservices)",
      job_category: "Công nghệ thông tin",
      location: "TP. Hồ Chí Minh",
      salary_range: "22 - 35 triệu",
      experience_required: "3 năm",
      employment_type: "Toàn thời gian",
      jd_text:
        "We are looking for a Python Backend Developer to build scalable REST APIs using Python and FastAPI. Responsibilities include designing relational & document databases (PostgreSQL, MongoDB), deploying containerized services with Docker, Redis caching, and integrating NLP / Transformers machine learning models into production.",
      description:
        "Xây dựng và tối ưu hệ thống RESTful API hiệu năng cao bằng Python (FastAPI). Thiết kế cơ sở dữ liệu PostgreSQL / MongoDB, đóng gói dịch vụ bằng Docker và phối hợp tích hợp các mô hình NLP/AI vào quy trình nghiệp vụ.",
      requirements:
        "Tối thiểu 3 năm kinh nghiệm phát triển Backend với Python (FastAPI hoặc Django). Thành thạo SQL, PostgreSQL, MongoDB, Docker, Git và kiến trúc REST API / Microservices.",
      required_skills: [
        "Python",
        "FastAPI",
        "PostgreSQL",
        "MongoDB",
        "Docker",
        "REST API",
        "Git",
      ],
      deadline: "2026-12-31",
      status: "active",
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900030000000000000002",
      id: 2,
      slug: "frontend-developer-reactjs-nextjs-fpt",
      company_id: 1,
      company_object_id: "671900020000000000000001",
      hr_user_id: 1,
      title: "Frontend Developer (ReactJS / Next.js / TypeScript)",
      job_category: "Công nghệ thông tin",
      location: "TP. Hồ Chí Minh",
      salary_range: "18 - 28 triệu",
      experience_required: "2 năm",
      employment_type: "Toàn thời gian",
      jd_text:
        "Hiring a Frontend Engineer experienced in JavaScript, TypeScript, ReactJS, Next.js and modern HTML / CSS (TailwindCSS). Collaborate with UI/UX designers on Figma and integrate REST API endpoints.",
      description:
        "Phát triển giao diện web hiện đại, tối ưu trải nghiệm người dùng và tốc độ tải trang trên nền tảng ReactJS 19, Next.js và TypeScript.",
      requirements:
        "Từ 2 năm kinh nghiệm làm việc với ReactJS, Next.js, TypeScript, HTML/CSS. Có khả năng đọc hiểu thiết kế trên Figma và kết nối REST API.",
      required_skills: [
        "JavaScript",
        "TypeScript",
        "ReactJS",
        "Next.js",
        "HTML / CSS",
        "UI/UX / Figma",
        "REST API",
      ],
      deadline: "2026-12-25",
      status: "active",
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900030000000000000003",
      id: 3,
      slug: "data-analyst-bi-sql-python-momo",
      company_id: 2,
      company_object_id: "671900020000000000000002",
      hr_user_id: 2,
      title: "Chuyên viên Phân tích Dữ liệu (Data Analyst — SQL / Python)",
      job_category: "Dữ liệu & AI",
      location: "TP. Hồ Chí Minh",
      salary_range: "16 - 25 triệu",
      experience_required: "1 năm",
      employment_type: "Toàn thời gian",
      jd_text:
        "Data Analyst role responsible for querying transactional data using SQL and PostgreSQL, analyzing user behavior with Python (pandas, numpy), and building interactive dashboards in Power BI / Excel.",
      description:
        "Phân tích dữ liệu giao dịch và hành vi người dùng trên siêu ứng dụng MoMo, xây dựng hệ thống báo cáo BI phục vụ ra quyết định.",
      requirements:
        "Tối thiểu 1 năm kinh nghiệm Data Analysis, thành thạo SQL, PostgreSQL, Python và các công cụ trực quan hóa dữ liệu.",
      required_skills: [
        "Python",
        "SQL",
        "PostgreSQL",
        "Data Analysis",
        "Excel / Văn phòng",
      ],
      deadline: "2026-12-20",
      status: "active",
      created_at: now,
      updated_at: now,
    },
  ];

  // ---------------------------------------------------------------------------
  // BẢNG 4: cv_profiles (Liên kết tới các file PDF thật trong /public/uploads/cvs/)
  // ---------------------------------------------------------------------------
  const cv_profiles: CvProfileRecord[] = [
    {
      _id: "671900040000000000000001",
      id: 1,
      user_id: 3,
      user_object_id: "671900010000000000000003",
      cv_title: "CV Senior Python Backend Developer — Nguyễn Minh Anh",
      file_path: "/uploads/cvs/Nguyen_Minh_Anh_Python_Backend_CV.pdf",
      file_url: "/uploads/cvs/Nguyen_Minh_Anh_Python_Backend_CV.pdf",
      file_name: "Nguyen_Minh_Anh_Python_Backend_CV.pdf",
      file_type: "pdf",
      file_size_bytes: 1420,
      raw_text:
        "Full Name: Nguyen Minh Anh | Email: minhanh.dev@gmail.com | Phone: 0912345678\nRole: Senior Python Backend Developer | Experience: 5 years of experience (2021 - 2026)\nEducation: Bachelor of Information Technology - University of Technology (DH Bach Khoa TP.HCM)\nTechnical Skills: Python, FastAPI, Django, PostgreSQL, MongoDB, Docker, Redis, Git, REST API, Microservices, AWS\nWork Experience:\n1. Senior Python Backend Engineer (2023 - 2026): Designed high-concurrency REST API services using Python, FastAPI, PostgreSQL and MongoDB. Containerized backend microservices with Docker, CI/CD and deployed on AWS Cloud. Integrated NLP / Transformers (BGE-M3) into recruitment pipeline.\n2. Python Backend Developer (2021 - 2023): Built backend APIs with Django REST Framework, SQL, Redis caching and Git workflow.",
      extracted_skills: [
        "Python",
        "FastAPI",
        "Django",
        "SQL",
        "PostgreSQL",
        "MongoDB",
        "Redis",
        "Docker",
        "AWS",
        "CI/CD",
        "Git",
        "REST API",
        "Microservices",
        "NLP / Transformers",
      ],
      years_of_experience: 5.0,
      total_experience_months: 60,
      education_level: "Đại học / Kỹ sư (Bachelor)",
      ocr_required: false,
      is_default: true,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900040000000000000002",
      id: 2,
      user_id: 4,
      user_object_id: "671900010000000000000004",
      cv_title: "CV Junior Data Analyst — Lê Hoàng Nam",
      file_path: "/uploads/cvs/Le_Hoang_Nam_Junior_Data_Analyst_CV.pdf",
      file_url: "/uploads/cvs/Le_Hoang_Nam_Junior_Data_Analyst_CV.pdf",
      file_name: "Le_Hoang_Nam_Junior_Data_Analyst_CV.pdf",
      file_type: "pdf",
      file_size_bytes: 1180,
      raw_text:
        "Full Name: Le Hoang Nam | Email: hoangnam.da@gmail.com | Phone: 0987654321\nRole: Junior Data Analyst | Experience: 1.5 years of experience (2024 - 2026)\nEducation: Bachelor of Data Science - University of Economics and Law\nTechnical Skills: Python, SQL, PostgreSQL, Data Analysis, Excel, Power BI, Git\nWork Experience:\n1. Junior Data Analyst (2024 - 2026): Analyzed business KPIs using Python (pandas, numpy) and complex SQL queries on PostgreSQL. Created interactive dashboards in Power BI and automated reporting scripts.",
      extracted_skills: [
        "Python",
        "SQL",
        "PostgreSQL",
        "Git",
        "Data Analysis",
        "Excel / Văn phòng",
      ],
      years_of_experience: 1.5,
      total_experience_months: 18,
      education_level: "Đại học / Kỹ sư (Bachelor)",
      ocr_required: false,
      is_default: true,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900040000000000000003",
      id: 3,
      user_id: 5,
      user_object_id: "671900010000000000000005",
      cv_title: "CV Kỹ sư Xây dựng (Civil Engineer) — Trần Quốc Bảo",
      file_path: "/uploads/cvs/Tran_Quoc_Bao_Civil_Engineer_CV.pdf",
      file_url: "/uploads/cvs/Tran_Quoc_Bao_Civil_Engineer_CV.pdf",
      file_name: "Tran_Quoc_Bao_Civil_Engineer_CV.pdf",
      file_type: "pdf",
      file_size_bytes: 1090,
      raw_text:
        "Full Name: Tran Quoc Bao | Email: quocbao.civil@gmail.com | Phone: 0933445566\nRole: Civil & Structural Engineer | Experience: 4 years of experience (2022 - 2026)\nEducation: Bachelor of Civil Engineering - University of Architecture\nTechnical Skills: AutoCAD, Structural Analysis, Project Management, Excel\nWork Experience:\n1. Site Civil Engineer (2022 - 2026): Supervised structural construction, AutoCAD drawings and quantity takeoff.",
      extracted_skills: ["Excel / Văn phòng", "AutoCAD / Xây dựng"],
      years_of_experience: 4.0,
      total_experience_months: 48,
      education_level: "Đại học / Kỹ sư (Bachelor)",
      ocr_required: false,
      is_default: true,
      created_at: now,
      updated_at: now,
    },
    {
      _id: "671900040000000000000004",
      id: 4,
      user_id: 6,
      user_object_id: "671900010000000000000006",
      cv_title: "CV Frontend Developer (ReactJS / Next.js) — Phạm Thảo Vy",
      file_path: "/uploads/cvs/Pham_Thao_Vy_ReactJS_Frontend_CV.pdf",
      file_url: "/uploads/cvs/Pham_Thao_Vy_ReactJS_Frontend_CV.pdf",
      file_name: "Pham_Thao_Vy_ReactJS_Frontend_CV.pdf",
      file_type: "pdf",
      file_size_bytes: 1210,
      raw_text:
        "Full Name: Pham Thao Vy | Email: thaovy.fe@gmail.com | Phone: 0977889900\nRole: Frontend Developer (ReactJS / Next.js) | Experience: 3 years of experience (2023 - 2026)\nEducation: Bachelor of Software Engineering - VNU-HCM University of Science\nTechnical Skills: JavaScript, TypeScript, ReactJS, Next.js, HTML / CSS, UI/UX / Figma, Git, REST API\nWork Experience:\n1. Frontend Engineer (2023 - 2026): Built responsive web applications with ReactJS, Next.js, TypeScript and TailwindCSS. Collaborated closely with UI/UX designers on Figma and integrated REST APIs.",
      extracted_skills: [
        "JavaScript",
        "TypeScript",
        "ReactJS",
        "Next.js",
        "Git",
        "REST API",
        "HTML / CSS",
        "UI/UX / Figma",
      ],
      years_of_experience: 3.0,
      total_experience_months: 36,
      education_level: "Đại học / Kỹ sư (Bachelor)",
      ocr_required: false,
      is_default: true,
      created_at: now,
      updated_at: now,
    },
  ];

  // ---------------------------------------------------------------------------
  // BẢNG 5: applications (Đơn nộp ứng tuyển — Khớp đúng 3 kịch bản Bảng 8 Báo cáo 3)
  // ---------------------------------------------------------------------------
  const applications: ApplicationRecord[] = [
    {
      _id: "671900050000000000000001",
      id: 1,
      job_id: 1,
      job_object_id: "671900030000000000000001",
      candidate_id: 3,
      candidate_object_id: "671900010000000000000003",
      cv_profile_id: 1,
      cv_profile_object_id: "671900040000000000000001",
      cover_letter:
        "Em có 5 năm kinh nghiệm phát triển hệ thống Backend với Python, FastAPI, PostgreSQL, MongoDB và Docker. Rất mong được đóng góp vào dự án AI Microservices tại FPT Software.",
      status: "interviewing",
      hr_notes:
        "Ứng viên có nền tảng Python/FastAPI và kinh nghiệm triển khai thực tế rất sát JD. Đã gửi lịch phỏng vấn vòng kỹ thuật.",
      applied_at: "2026-10-21T09:30:00.000Z",
      updated_at: "2026-10-22T14:15:00.000Z",
    },
    {
      _id: "671900050000000000000002",
      id: 2,
      job_id: 1,
      job_object_id: "671900030000000000000001",
      candidate_id: 4,
      candidate_object_id: "671900010000000000000004",
      cv_profile_id: 2,
      cv_profile_object_id: "671900040000000000000002",
      cover_letter:
        "Em có nền tảng tốt về Python, SQL và PostgreSQL trong phân tích dữ liệu, mong muốn chuyển hướng sang vị trí Python Backend Developer.",
      status: "reviewing",
      hr_notes:
        "Điểm AI cao (82.4) do khớp nhiều từ khóa Python/SQL/PostgreSQL, nhưng cần kiểm tra thêm kinh nghiệm FastAPI và Docker khi xem CV gốc.",
      applied_at: "2026-10-22T10:20:00.000Z",
      updated_at: "2026-10-22T16:00:00.000Z",
    },
    {
      _id: "671900050000000000000003",
      id: 3,
      job_id: 1,
      job_object_id: "671900030000000000000001",
      candidate_id: 5,
      candidate_object_id: "671900010000000000000005",
      cv_profile_id: 3,
      cv_profile_object_id: "671900040000000000000003",
      cover_letter:
        "Tôi muốn tìm hiểu cơ hội chuyển ngành sang lĩnh vực công nghệ phần mềm.",
      status: "rejected",
      hr_notes:
        "Hồ sơ chuyên ngành Kỹ sư xây dựng (AutoCAD), chưa có nền tảng lập trình Backend Python.",
      applied_at: "2026-10-22T11:00:00.000Z",
      updated_at: "2026-10-23T08:30:00.000Z",
    },
    {
      _id: "671900050000000000000004",
      id: 4,
      job_id: 2,
      job_object_id: "671900030000000000000002",
      candidate_id: 6,
      candidate_object_id: "671900010000000000000006",
      cv_profile_id: 4,
      cv_profile_object_id: "671900040000000000000004",
      cover_letter:
        "Em có 3 năm kinh nghiệm xây dựng ứng dụng web với ReactJS, Next.js, TypeScript và TailwindCSS.",
      status: "accepted",
      hr_notes: "Ứng viên vượt qua vòng phỏng vấn kỹ thuật xuất sắc, đã gửi Offer.",
      applied_at: "2026-10-20T15:00:00.000Z",
      updated_at: "2026-10-23T09:00:00.000Z",
    },
  ];

  // ---------------------------------------------------------------------------
  // BẢNG 6: ai_evaluations (Kết quả đánh giá AI 1-1 với applications)
  // Khớp chính xác số liệu thực nghiệm mô hình BAAI/bge-m3 Song ngữ (Tuần 3)
  // ---------------------------------------------------------------------------
  const ai_evaluations: AiEvaluationRecord[] = [
    {
      _id: "671900060000000000000001",
      id: 1,
      application_id: 1,
      application_object_id: "671900050000000000000001",
      model_name: "AI Đúng Việc",
      model_version: "bge-m3-hybrid-bilingual-v2 (epoch-14-val-f1-0.7804)",
      match_score: 98.01,
      predicted_label: "Good Fit",
      prob_good: 0.9771,
      prob_potential: 0.006,
      prob_no_fit: 0.0168,
      probabilities: {
        no_fit: 0.0168,
        potential_fit: 0.006,
        good_fit: 0.9771,
      },
      matched_skills: [
        "Python",
        "FastAPI",
        "PostgreSQL",
        "MongoDB",
        "Docker",
        "REST API",
        "Git",
      ],
      missing_skills: [],
      explanation:
        "Hồ sơ rất phù hợp với vị trí tuyển dụng (98/100 điểm). Ứng viên có 5 năm kinh nghiệm, đáp ứng đầy đủ 7/7 kỹ năng yêu cầu (Python, FastAPI, PostgreSQL, MongoDB, Docker, REST API, Git). Đề xuất: Ưu tiên mời phỏng vấn.",
      processed_time_ms: 38,
      evaluation_status: "completed",
      created_at: "2026-10-21T09:30:01.000Z",
    },
    {
      _id: "671900060000000000000002",
      id: 2,
      application_id: 2,
      application_object_id: "671900050000000000000002",
      model_name: "AI Đúng Việc",
      model_version: "bge-m3-hybrid-bilingual-v2 (epoch-14-val-f1-0.7804)",
      match_score: 1.77,
      predicted_label: "No Fit",
      prob_good: 0.0088,
      prob_potential: 0.0178,
      prob_no_fit: 0.9734,
      probabilities: {
        no_fit: 0.9734,
        potential_fit: 0.0178,
        good_fit: 0.0088,
      },
      matched_skills: ["Python", "PostgreSQL", "Git"],
      missing_skills: ["FastAPI", "MongoDB", "Docker", "REST API"],
      explanation:
        "Hồ sơ chưa phù hợp với yêu cầu của vị trí (2/100 điểm). Ứng viên có định hướng Phân tích dữ liệu (1.5 năm kinh nghiệm), chưa đáp ứng yêu cầu 3 năm kinh nghiệm Backend và còn thiếu 4 kỹ năng trọng tâm (FastAPI, MongoDB, Docker, REST API).",
      processed_time_ms: 35,
      evaluation_status: "completed",
      created_at: "2026-10-22T10:20:01.000Z",
    },
    {
      _id: "671900060000000000000003",
      id: 3,
      application_id: 3,
      application_object_id: "671900050000000000000003",
      model_name: "AI Đúng Việc",
      model_version: "bge-m3-hybrid-bilingual-v2 (epoch-14-val-f1-0.7804)",
      match_score: 2.7,
      predicted_label: "No Fit",
      prob_good: 0.0222,
      prob_potential: 0.0094,
      prob_no_fit: 0.9683,
      probabilities: {
        no_fit: 0.9683,
        potential_fit: 0.0094,
        good_fit: 0.0222,
      },
      matched_skills: [],
      missing_skills: [
        "Python",
        "FastAPI",
        "PostgreSQL",
        "MongoDB",
        "Docker",
        "REST API",
        "Git",
      ],
      explanation:
        "Hồ sơ chưa phù hợp với yêu cầu của vị trí (3/100 điểm). Ứng viên thuộc nhóm ngành Kỹ thuật Xây dựng, chưa đáp ứng các kỹ năng chuyên môn bắt buộc của vị trí này.",
      processed_time_ms: 32,
      evaluation_status: "completed",
      created_at: "2026-10-22T11:00:01.000Z",
    },
    {
      _id: "671900060000000000000004",
      id: 4,
      application_id: 4,
      application_object_id: "671900050000000000000004",
      model_name: "AI Đúng Việc",
      model_version: "bge-m3-hybrid-bilingual-v2 (epoch-14-val-f1-0.7804)",
      match_score: 97.79,
      predicted_label: "Good Fit",
      prob_good: 0.9749,
      prob_potential: 0.0061,
      prob_no_fit: 0.019,
      probabilities: {
        no_fit: 0.019,
        potential_fit: 0.0061,
        good_fit: 0.9749,
      },
      matched_skills: [
        "JavaScript",
        "TypeScript",
        "ReactJS",
        "Next.js",
        "HTML / CSS",
        "UI/UX / Figma",
        "REST API",
      ],
      missing_skills: [],
      explanation:
        "Hồ sơ rất phù hợp với vị trí tuyển dụng (98/100 điểm). Ứng viên có 3.5 năm kinh nghiệm, đáp ứng đầy đủ 7/7 kỹ năng yêu cầu (JavaScript, TypeScript, ReactJS, Next.js, HTML / CSS, UI/UX / Figma, REST API). Đề xuất: Ưu tiên mời phỏng vấn.",
      processed_time_ms: 36,
      evaluation_status: "completed",
      created_at: "2026-10-20T15:00:01.000Z",
    },
  ];

  return {
    counters: {
      users: users.length,
      companies: companies.length,
      jobs: jobs.length,
      cv_profiles: cv_profiles.length,
      applications: applications.length,
      ai_evaluations: ai_evaluations.length,
      password_resets: 0,
    },
    users,
    companies,
    jobs,
    cv_profiles,
    applications,
    ai_evaluations,
    candidate_profiles: [],
    interviews: [],
    notifications: [],
    application_notes: [],
    password_resets: [],
  };
}

/** Dấu vân tay nội dung JD + kỹ năng yêu cầu: đổi JD -> điểm AI cũ được đánh dấu "lỗi thời". */
export function computeJdHash(job: Pick<JobRecord, "title" | "jd_text" | "requirements" | "required_skills">): string {
  const basis = [job.title, job.jd_text, job.requirements, [...(job.required_skills || [])].sort().join("|")].join("\n");
  return crypto.createHash("sha1").update(basis).digest("hex").slice(0, 16);
}

/** Bổ sung các collection mới & schema migration trong bộ nhớ (không ghi file JSON). */
function migrateDbInMemory(db: DatabaseDocument): { db: DatabaseDocument; changed: boolean } {
  let changed = false;
  for (const key of ["candidate_profiles", "interviews", "notifications", "application_notes", "password_resets"] as const) {
    if (!Array.isArray(db[key])) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (db as any)[key] = [];
      changed = true;
    }
    if (typeof db.counters[key] !== "number") {
      db.counters[key] = db[key].length;
      changed = true;
    }
  }
  db.meta = db.meta || {};

  // Schema v2: pipeline trạng thái thống nhất + lịch sử + dấu vân tay JD
  if ((db.meta.schema_version || 0) < 2) {
    for (const app of db.applications) {
      if (app.status === "shortlisted") app.status = "interviewing";
      if (!Array.isArray(app.status_history)) {
        app.status_history = [
          { from: null, to: "pending", by_user_id: app.candidate_id, by_role: "candidate", at: app.applied_at },
        ];
        if (app.status !== "pending") {
          app.status_history.push({
            from: "pending",
            to: app.status,
            by_user_id: db.jobs.find((j) => j.id === app.job_id)?.hr_user_id || 0,
            by_role: "hr",
            at: app.updated_at,
          });
        }
      }
      if (app.hr_notes && !db.application_notes.some((n) => n.application_id === app.id)) {
        const job = db.jobs.find((j) => j.id === app.job_id);
        const author = db.users.find((u) => u.id === job?.hr_user_id);
        const nextId = (db.counters.application_notes || 0) + 1;
        db.counters.application_notes = nextId;
        db.application_notes.push({
          _id: generateObjectId(),
          id: nextId,
          application_id: app.id,
          author_id: author?.id || 0,
          author_name: author?.full_name || "Nhà tuyển dụng",
          content: app.hr_notes,
          created_at: app.updated_at,
        });
      }
    }
    for (const job of db.jobs) {
      job.jd_hash = computeJdHash(job);
      job.view_count = job.view_count || 0;
      job.source = job.source || "hr";
      if (!job.published_at && job.status === "active") job.published_at = job.created_at;
      for (const app of db.applications.filter((a) => a.job_id === job.id)) {
        const ev = db.ai_evaluations.find((e) => e.application_id === app.id);
        if (ev && !ev.jd_hash) ev.jd_hash = job.jd_hash;
      }
    }
    for (const c of db.companies) {
      if (!c.slug) c.slug = `${slugifyVietnamese(c.company_name || c.name)}-${c.id}`;
    }
    db.meta.schema_version = 2;
    changed = true;
  }

  // Schema v3: đảm bảo file_url chuẩn bảo mật
  if ((db.meta.schema_version || 0) < 3) {
    const storageDir = path.join(process.cwd(), "storage", "cvs");
    for (const cv of db.cv_profiles) {
      if (!cv.file_path?.startsWith("/uploads/cvs/")) continue;
      const src = path.join(process.cwd(), "public", cv.file_path);
      if (!fs.existsSync(src)) continue;
      try {
        if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });
        const name = path.basename(src);
        fs.renameSync(src, path.join(storageDir, name));
        cv.file_path = `storage/cvs/${name}`;
      } catch {
        continue;
      }
    }
    for (const cv of db.cv_profiles) cv.file_url = `/api/files/cv/${cv.id}`;
    db.meta.schema_version = 3;
    changed = true;
  }

  // Catalog v4: đồng bộ doanh nghiệp xác thực MST thật + tin tuyển dụng thật gắn với HR
  if ((db.meta.catalog_version || 0) < CATALOG_VERSION) {
    importStaticCatalog(db, {
      generateObjectId: () => generateObjectId(),
      computeJdHash,
      hashPassword,
      slugifyVietnamese,
    });
    db.meta.catalog_version = CATALOG_VERSION;
    changed = true;
  }

  return { db, changed };
}

interface SystemDoc {
  _id: string;
  values: Record<string, unknown>;
}

interface DbSnapshot {
  collections: Map<CollectionKey, Map<number, string>>;
  counters: string;
  meta: string;
}

const dbSnapshots = new WeakMap<DatabaseDocument, DbSnapshot>();

function buildSnapshot(db: DatabaseDocument): DbSnapshot {
  const collections = new Map<CollectionKey, Map<number, string>>();
  for (const key of COLLECTION_KEYS) {
    const map = new Map<number, string>();
    const rows = (db[key] || []) as Array<{ id: number }>;
    for (const row of rows) {
      map.set(row.id, JSON.stringify(row));
    }
    collections.set(key, map);
  }
  return {
    collections,
    counters: JSON.stringify(db.counters || {}),
    meta: JSON.stringify(db.meta || {}),
  };
}

function loadSeedDocument(): DatabaseDocument {
  if (fs.existsSync(SEED_JSON_FILE)) {
    try {
      const raw = fs.readFileSync(SEED_JSON_FILE, "utf-8");
      const parsed = JSON.parse(raw) as DatabaseDocument;
      return migrateDbInMemory(parsed).db;
    } catch {
      // Fallback sang bộ seed mặc định trong code nếu file JSON seed bị hỏng
    }
  }
  return migrateDbInMemory(buildInitialDatabase()).db;
}

declare global {
  var __dungviecMongoInitPromise: Promise<void> | undefined;
}

let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => {});
  return run;
}

async function seedMongoFromInitial(): Promise<void> {
  const mdb = await getMongoDb();
  const initial = loadSeedDocument();

  await Promise.all(
    COLLECTION_KEYS.map(async (key) => {
      const rows = (initial[key] || []) as Array<{ _id?: string; id: number }>;
      if (rows.length === 0) return;
      const docs = rows.map((r) => toMongoDoc(r));
      await mdb.collection(key).insertMany(docs, { ordered: false }).catch((err) => {
        // Bỏ qua trùng nếu 2 worker cùng khởi tạo song song
        if (err && typeof err === "object" && "code" in err && err.code === 11000) return;
        throw err;
      });
    })
  );

  const sysColl = mdb.collection<SystemDoc>(SYSTEM_COLLECTION);
  await sysColl.updateOne(
    { _id: "counters" },
    { $set: { values: initial.counters as unknown as Record<string, unknown> } },
    { upsert: true }
  );
  await sysColl.updateOne(
    { _id: "meta" },
    { $set: { values: (initial.meta || {}) as Record<string, unknown> } },
    { upsert: true }
  );
}

async function ensureMongoInitialized(): Promise<void> {
  if (!globalThis.__dungviecMongoInitPromise) {
    globalThis.__dungviecMongoInitPromise = (async () => {
      const mdb = await getMongoDb();
      await ensureMongoIndexes(mdb);

      const userCount = await mdb.collection("users").estimatedDocumentCount();
      if (userCount === 0) {
        await seedMongoFromInitial();
        return;
      }

      // Kiểm tra phiên bản schema/catalog nếu nâng cấp trên DB đang tồn tại
      const metaDoc = await mdb.collection<SystemDoc>(SYSTEM_COLLECTION).findOne({ _id: "meta" });
      const meta = (metaDoc?.values || {}) as { schema_version?: number; catalog_version?: number };
      if ((meta.schema_version || 0) < 3 || (meta.catalog_version || 0) < CATALOG_VERSION) {
        const current = await fetchRawDocumentFromMongo();
        const { changed } = migrateDbInMemory(current);
        if (changed) {
          await writeDbInternal(current);
        }
      }
    })().catch((err) => {
      globalThis.__dungviecMongoInitPromise = undefined;
      throw err;
    });
  }
  return globalThis.__dungviecMongoInitPromise;
}

async function fetchRawDocumentFromMongo(): Promise<DatabaseDocument> {
  const mdb = await getMongoDb();
  const sysColl = mdb.collection<SystemDoc>(SYSTEM_COLLECTION);

  const [collResults, sysDocs] = await Promise.all([
    Promise.all(
      COLLECTION_KEYS.map((key) =>
        mdb.collection(key).find({}).sort({ id: 1 }).toArray()
      )
    ),
    sysColl.find({ _id: { $in: ["counters", "meta"] } }).toArray(),
  ]);

  const docMap = new Map<string, unknown[]>();
  COLLECTION_KEYS.forEach((key, idx) => {
    docMap.set(
      key,
      collResults[idx].map((raw) => fromMongoDoc(raw))
    );
  });

  const countersDoc = sysDocs.find((d) => d._id === "counters");
  const metaDoc = sysDocs.find((d) => d._id === "meta");

  const db = {
    counters: (countersDoc?.values || {}) as DatabaseDocument["counters"],
    meta: (metaDoc?.values || {}) as DatabaseDocument["meta"],
    users: (docMap.get("users") || []) as UserRecord[],
    companies: (docMap.get("companies") || []) as CompanyRecord[],
    jobs: (docMap.get("jobs") || []) as JobRecord[],
    cv_profiles: (docMap.get("cv_profiles") || []) as CvProfileRecord[],
    applications: (docMap.get("applications") || []) as ApplicationRecord[],
    ai_evaluations: (docMap.get("ai_evaluations") || []) as AiEvaluationRecord[],
    candidate_profiles: (docMap.get("candidate_profiles") || []) as CandidateProfileRecord[],
    interviews: (docMap.get("interviews") || []) as InterviewRecord[],
    application_notes: (docMap.get("application_notes") || []) as ApplicationNoteRecord[],
    notifications: (docMap.get("notifications") || []) as NotificationRecord[],
    password_resets: (docMap.get("password_resets") || []) as PasswordResetRecord[],
  } as DatabaseDocument;

  for (const key of COLLECTION_KEYS) {
    if (typeof db.counters[key] !== "number") {
      const rows = db[key] as Array<{ id: number }>;
      db.counters[key] = rows.reduce((mx, r) => Math.max(mx, r.id || 0), 0);
    }
  }

  return db;
}

async function writeDbInternal(db: DatabaseDocument): Promise<void> {
  const mdb = await getMongoDb();
  const prevSnap = dbSnapshots.get(db);

  await Promise.all(
    COLLECTION_KEYS.map(async (key) => {
      const rows = (db[key] || []) as Array<{ _id?: string; id: number }>;
      const prevMap = prevSnap?.collections.get(key);
      const ops: AnyBulkWriteOperation<Document>[] = [];
      const currentIds = new Set<number>();

      for (const row of rows) {
        currentIds.add(row.id);
        const serialized = JSON.stringify(row);
        if (!prevMap || prevMap.get(row.id) !== serialized) {
          const bsonDoc = toMongoDoc(row);
          ops.push({
            replaceOne: {
              filter: { _id: toBsonId(row._id) },
              replacement: bsonDoc,
              upsert: true,
            },
          });
        }
      }

      if (prevMap) {
        const deletedIds: number[] = [];
        for (const oldId of prevMap.keys()) {
          if (!currentIds.has(oldId)) {
            deletedIds.push(oldId);
          }
        }
        if (deletedIds.length > 0) {
          ops.push({
            deleteMany: { filter: { id: { $in: deletedIds } } },
          });
        }
      } else {
        ops.push({
          deleteMany: { filter: { id: { $nin: Array.from(currentIds) } } },
        });
      }

      if (ops.length > 0) {
        await mdb.collection(key).bulkWrite(ops, { ordered: false });
      }
    })
  );

  const sysColl = mdb.collection<SystemDoc>(SYSTEM_COLLECTION);
  const countersSerialized = JSON.stringify(db.counters || {});
  if (!prevSnap || prevSnap.counters !== countersSerialized) {
    const maxFields: Record<string, number> = {};
    for (const [k, v] of Object.entries(db.counters || {})) {
      if (typeof v === "number") {
        maxFields[`values.${k}`] = v;
      }
    }
    if (Object.keys(maxFields).length > 0) {
      await sysColl.updateOne(
        { _id: "counters" },
        { $max: maxFields },
        { upsert: true }
      );
    }
  }

  const metaSerialized = JSON.stringify(db.meta || {});
  if (!prevSnap || prevSnap.meta !== metaSerialized) {
    await sysColl.updateOne(
      { _id: "meta" },
      { $set: { values: (db.meta || {}) as Record<string, unknown> } },
      { upsert: true }
    );
  }

  dbSnapshots.set(db, buildSnapshot(db));
}

export async function ensureDbReady(): Promise<void> {
  await ensureMongoInitialized();
}

export async function enforceJobDeadlinesMongo(): Promise<void> {
  await ensureMongoInitialized();
  const mdb = await getMongoDb();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const nowIso = new Date().toISOString();
  await mdb.collection("jobs").updateMany(
    { status: "active", deadline: { $gt: "", $lt: today } },
    { $set: { status: "closed", closed_at: nowIso, updated_at: nowIso } }
  );
}

export async function readDb(): Promise<DatabaseDocument> {
  await ensureMongoInitialized();
  const db = await fetchRawDocumentFromMongo();
  dbSnapshots.set(db, buildSnapshot(db));
  return db;
}

export async function writeDb(db: DatabaseDocument): Promise<void> {
  await ensureMongoInitialized();
  await enqueueWrite(() => writeDbInternal(db));
}

/**
 * Tự động kiểm tra Quy tắc QT-03: Tin tuyển dụng quá hạn deadline tự động chuyển sang 'closed'
 */
export async function enforceJobDeadlines(db: DatabaseDocument): Promise<boolean> {
  // Ngày theo giờ Việt Nam (UTC+7) để tin không bị đóng sớm/muộn 7 tiếng
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  let changed = false;
  for (const job of db.jobs) {
    if (job.status === "active" && job.deadline && job.deadline < today) {
      job.status = "closed";
      job.closed_at = new Date().toISOString();
      job.updated_at = job.closed_at;
      changed = true;
    }
  }
  if (changed) {
    await writeDb(db);
  }
  return changed;
}

export function sanitizeUser(user: UserRecord) {
  return {
    _id: user._id,
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    phone: user.phone,
    role: user.role,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export async function getUserWithContext(userId: number) {
  const db = await readDb();
  await enforceJobDeadlines(db);
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  const company =
    user.role === "hr"
      ? db.companies.find((c) => c.hr_user_id === user.id) || null
      : null;

  const cvProfiles =
    user.role === "candidate"
      ? db.cv_profiles
          .filter((cv) => cv.user_id === user.id && !cv.archived)
          .sort((a, b) => b.id - a.id)
      : [];

  const candidateProfile =
    user.role === "candidate"
      ? db.candidate_profiles.find((p) => p.user_id === user.id) || null
      : null;

  const appliedJobIds =
    user.role === "candidate"
      ? Array.from(
          new Set(
            db.applications
              .filter(
                (a) =>
                  a.candidate_id === user.id &&
                  normalizeStatus(a.status) !== "withdrawn"
              )
              .map((a) => a.job_id)
          )
        )
      : [];

  return {
    user: sanitizeUser(user),
    company,
    cv_profiles: cvProfiles,
    candidate_profile: candidateProfile,
    applied_job_ids: appliedJobIds,
  };
}

export type {
  AiEvaluationRecord,
  ApplicationNoteRecord,
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfileRecord,
  InterviewRecord,
  NotificationRecord,
  CompanyRecord,
  CvProfileRecord,
  DatabaseDocument,
  JobRecord,
  JobStatus,
  PasswordResetRecord,
  UserRecord,
  UserRole,
};
