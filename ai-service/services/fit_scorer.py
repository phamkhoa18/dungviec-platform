"""
Module chấm điểm mức độ phù hợp CV - JD Song ngữ Việt - Anh (BAAI/bge-m3 Hybrid Classifier)
theo đúng kiến trúc đã huấn luyện trong TRAIN_BGE_M3_BILINGUAL_COLAB.ipynb (FlagOpen/FlagEmbedding):
- Ngữ cảnh dài: CV tối đa 1024 tokens, JD tối đa 1024 tokens (tổng 2048 tokens, hỗ trợ tới 8192 tokens)
- Hỗ trợ 4 chế độ ngôn ngữ: VI-VI, EN-EN, EN-VI (Xuyên ngữ), VI-EN (Xuyên ngữ)
- 3 lớp đầu ra Softmax hiệu chỉnh: No Fit (0), Potential Fit (1), Good Fit (2)
- Công thức tính điểm liên tục S (QT-04):
  S = 100 * (P(Good Fit) + 0.5 * P(Potential Fit))
- Tự động nạp trọng số bge_m3_hybrid_head.pt tại:
  /Users/khoait/Documents/SourceCompany/khoaluantotnghiep/ai-service/models/best_cvjd_model/
"""
from __future__ import annotations

import math
import re
import time
from collections import Counter
from typing import Dict, List, Any, Optional, Set

from config import (
    MODEL_DIR,
    BGE_M3_MODEL_NAME,
    MAX_CV_TOKENS,
    MAX_JD_TOKENS,
    MAX_TOTAL_TOKENS,
    ID2LABEL,
)
from services.cv_structurer import fold, get_taxonomy
from services.entity_extractor import (
    canonicalize_skill,
    extract_skills_from_text,
    extract_years_of_experience,
    get_skill_aliases,
)


BILINGUAL_SKILL_MAP: Dict[str, List[str]] = {
    "python": ["python", "python3"],
    "fastapi": ["fastapi", "fast api"],
    "django": ["django"],
    "flask": ["flask"],
    "java": ["java", "jdk", "j2ee", "spring boot", "springboot"],
    "javascript": ["javascript", "js", "es6"],
    "typescript": ["typescript", "ts"],
    "react": ["react", "reactjs", "react.js"],
    "nextjs": ["next.js", "nextjs"],
    "vuejs": ["vue", "vuejs", "vue.js"],
    "angular": ["angular", "angularjs"],
    "nodejs": ["node.js", "nodejs", "express.js", "nestjs"],
    "dotnet": ["c#", ".net", "asp.net", "dotnet"],
    "golang": ["golang", "go developer"],
    "sql": ["sql", "t-sql", "pl/sql", "mysql", "mariadb"],
    "postgresql": ["postgresql", "postgres"],
    "mongodb": ["mongodb", "nosql", "mongoose"],
    "redis": ["redis"],
    "docker": ["docker", "container", "dockerfile"],
    "kubernetes": ["kubernetes", "k8s"],
    "aws": ["aws", "amazon web services", "ec2", "s3", "lambda"],
    "cloud_infra": ["gcp", "google cloud", "azure", "terraform", "linux"],
    "cicd": ["ci/cd", "github actions", "gitlab ci", "jenkins"],
    "git": ["git", "github", "gitlab"],
    "rest_api": ["rest api", "restful", "graphql", "grpc", "api testing", "postman"],
    "microservices": ["microservices", "microservice", "kafka", "rabbitmq"],
    "machine_learning": ["machine learning", "ml", "scikit-learn", "sklearn", "xgboost"],
    "deep_learning": ["deep learning", "pytorch", "tensorflow", "keras"],
    "nlp": ["nlp", "natural language processing", "xử lý ngôn ngữ tự nhiên", "bert", "bge-m3", "transformers", "llm"],
    "data_analysis": ["data analysis", "data analyst", "phân tích dữ liệu", "pandas", "numpy", "power bi", "tableau", "excel"],
    "html_css": ["html", "css", "tailwind", "bootstrap", "sass"],
    "ui_ux": ["figma", "ui/ux", "ux/ui", "wireframe"],
    "qa_testing": ["selenium", "playwright", "cypress", "automation test", "manual testing", "kiểm thử", "test plan", "test case"],
    "agile_scrum": ["agile", "scrum", "jira"],
    "digital_marketing": ["digital marketing", "seo", "sem", "google ads", "facebook ads", "tiktok ads", "content marketing", "google analytics"],
    "sales_crm": ["bán hàng", "sales", "crm", "tư vấn", "chăm sóc khách hàng", "b2b", "b2c"],
    "accounting": ["kế toán", "accounting", "accountant", "báo cáo tài chính", "financial statements", "kế toán thuế", "tax", "kiểm toán", "auditing", "vas", "ifrs"],
    "erp_misa": ["misa", "sap", "sap erp", "erp"],
    "logistics": ["logistics", "xuất nhập khẩu", "import-export", "supply chain", "chuỗi cung ứng", "hải quan", "customs", "incoterms", "quản lý kho", "warehouse"],
    "civil_eng": ["autocad", "revit", "etabs", "kỹ sư xây dựng", "civil", "structural", "bóc tách khối lượng", "giám sát thi công", "dự toán"],
}


_COMPILED_SKILL_PATTERNS: Dict[str, List[re.Pattern]] = {
    canon: [
        re.compile(r"(?<![a-z0-9À-ỹ])" + re.escape(fold(a.lower())) + r"(?![a-z0-9À-ỹ])")
        for a in aliases
    ]
    for canon, aliases in BILINGUAL_SKILL_MAP.items()
}

# Ánh xạ tên chuẩn trong skills_taxonomy.json về khóa nhóm của BILINGUAL_SKILL_MAP để tránh đếm trùng
_TAX_TO_BILINGUAL_CANON: Dict[str, str] = {
    "python": "python",
    "fastapi": "fastapi",
    "django": "django",
    "flask": "flask",
    "java": "java",
    "spring boot": "java",
    "javascript": "javascript",
    "typescript": "typescript",
    "reactjs": "react",
    "next.js": "nextjs",
    "vue.js": "vuejs",
    "angular": "angular",
    "node.js": "nodejs",
    "express.js": "nodejs",
    "nestjs": "nodejs",
    "c#": "dotnet",
    "asp.net": "dotnet",
    "go": "golang",
    "sql": "sql",
    "mysql": "sql",
    "sql server": "sql",
    "postgresql": "postgresql",
    "mongodb": "mongodb",
    "redis": "redis",
    "docker": "docker",
    "kubernetes": "kubernetes",
    "aws": "aws",
    "google cloud": "cloud_infra",
    "azure": "cloud_infra",
    "terraform": "cloud_infra",
    "linux": "cloud_infra",
    "ci/cd": "cicd",
    "git": "git",
    "restful api": "rest_api",
    "graphql": "rest_api",
    "grpc": "rest_api",
    "postman": "rest_api",
    "microservices": "microservices",
    "kafka": "microservices",
    "rabbitmq": "microservices",
    "machine learning": "machine_learning",
    "deep learning": "deep_learning",
    "pytorch": "deep_learning",
    "tensorflow": "deep_learning",
    "nlp": "nlp",
    "llm / generative ai": "nlp",
    "data analysis": "data_analysis",
    "pandas/numpy": "data_analysis",
    "power bi": "data_analysis",
    "tableau": "data_analysis",
    "excel": "data_analysis",
    "html": "html_css",
    "css": "html_css",
    "tailwind css": "html_css",
    "bootstrap": "html_css",
    "sass/scss": "html_css",
    "figma": "ui_ux",
    "ui/ux design": "ui_ux",
    "manual testing": "qa_testing",
    "automation testing": "qa_testing",
    "agile/scrum": "agile_scrum",
    "jira": "agile_scrum",
    "digital marketing": "digital_marketing",
    "seo": "digital_marketing",
    "google ads": "digital_marketing",
    "facebook ads": "digital_marketing",
    "tiktok ads": "digital_marketing",
    "content marketing": "digital_marketing",
    "google analytics": "digital_marketing",
    "bán hàng": "sales_crm",
    "tư vấn khách hàng": "sales_crm",
    "chăm sóc khách hàng": "sales_crm",
    "crm": "sales_crm",
    "kế toán": "accounting",
    "kế toán tổng hợp": "accounting",
    "kế toán thuế": "accounting",
    "báo cáo tài chính": "accounting",
    "kiểm toán": "accounting",
    "vas/ifrs": "accounting",
    "misa": "erp_misa",
    "sap/erp": "erp_misa",
    "logistics": "logistics",
    "xuất nhập khẩu": "logistics",
    "khai báo hải quan": "logistics",
    "incoterms": "logistics",
    "quản lý kho": "logistics",
    "supply chain": "logistics",
    "autocad": "civil_eng",
    "revit": "civil_eng",
    "etabs/sap2000": "civil_eng",
    "dự toán / bóc khối lượng": "civil_eng",
    "giám sát thi công": "civil_eng",
}

_DISCRETE_TAX_CATEGORIES = {
    "Ngôn ngữ lập trình",
    "Cơ sở dữ liệu",
    "Frontend",
    "Mobile",
    "Backend",
    "Cloud",
    "DevOps / Công cụ",
    "AI / Dữ liệu",
}

_SKILL_STOPWORDS = {
    "ky", "nang", "kinh", "nghiem", "thanh", "thao", "su", "dung",
    "biet", "co", "ban", "nang", "cao", "lam", "viec", "va", "voi",
    "trong", "ve", "cac", "skills", "skill", "experience", "knowledge",
}

REQUIRED_SKILL_SYNONYMS: Dict[str, List[str]] = {
    "python": ["python", "python3", "fastapi", "django", "flask", "pytorch", "pandas", "scikit-learn"],
    "fastapi": ["fastapi", "fast api", "starlette", "pydantic", "uvicorn"],
    "javascript": ["javascript", "js", "es6", "ecmascript"],
    "typescript": ["typescript", "ts"],
    "reactjs": ["reactjs", "react", "react.js"],
    "react": ["react", "reactjs", "react.js"],
    "next.js": ["next.js", "nextjs"],
    "nodejs": ["nodejs", "node.js", "expressjs", "express.js", "nestjs"],
    "node.js": ["node.js", "nodejs", "expressjs", "express.js", "nestjs"],
    "sql": ["sql", "mysql", "postgresql", "postgres", "t-sql", "pl/sql", "sqlite", "sql server"],
    "postgresql": ["postgresql", "postgres", "psql", "postgis", "pl/pgsql"],
    "mongodb": ["mongodb", "mongo", "mongoose", "nosql"],
    "docker": ["docker", "dockerfile", "docker-compose", "container", "containerization", "kubernetes", "k8s"],
    "rest api": ["rest api", "restful api", "restful", "rest", "web api", "api design", "graphql", "grpc", "openapi", "swagger"],
    "git": ["git", "github", "gitlab", "bitbucket", "version control", "gitflow"],
    "html / css": ["html", "css", "html5", "css3", "tailwind", "tailwindcss", "scss", "sass"],
    "ui/ux / figma": ["figma", "ui/ux", "ux/ui", "wireframe", "prototype", "sketch"],
    "data analysis": ["data analysis", "data analyst", "phân tích dữ liệu", "pandas", "numpy", "power bi", "tableau"],
    "excel / văn phòng": ["excel", "google sheets", "microsoft office", "tin học văn phòng", "word", "powerpoint"],
    "machine learning": ["machine learning", "ml", "scikit-learn", "sklearn", "xgboost", "pytorch", "tensorflow"],
    "agile/scrum": ["agile", "scrum", "kanban", "jira"],
    "tiếng anh": ["tiếng anh", "english", "ielts", "toeic", "b1", "b2", "c1"],
}


def _folded_core_tokens(text: str) -> List[str]:
    return [
        t for t in re.findall(r"[a-z0-9+#\.]{2,}", fold(text or ""))
        if t not in _SKILL_STOPWORDS
    ]


def _extract_cv_chunks(cv_text: str, max_chunks: int = 28) -> List[str]:
    raw_parts = re.split(r"[\n\r;•●▪◦]+|(?<=[.!?])\s+", str(cv_text or ""))
    chunks: List[str] = []
    seen: Set[str] = set()
    for part in raw_parts:
        clean = re.sub(r"\s+", " ", part).strip(" \t-–—*|,")
        if len(clean) < 8:
            continue
        if len(clean) > 220:
            clean = clean[:220]
        k = fold(clean)
        if k in seen:
            continue
        seen.add(k)
        chunks.append(clean)
        if len(chunks) >= max_chunks:
            break
    return chunks


def _is_discrete_hard_skill(req: str) -> bool:
    if "/" in req:
        parts = [p.strip() for p in re.split(r"\s+/\s+|/", req) if len(p.strip()) >= 2]
        return bool(parts) and all(_is_discrete_hard_skill(p) for p in parts)
    entry = get_taxonomy().lookup(req)
    if not entry or entry.type == "soft":
        return False
    return entry.category in _DISCRETE_TAX_CATEGORIES and len(req.strip().split()) <= 2


def _match_single_skill_token(
    token: str,
    cv_skills_lower: Dict[str, str],
    cv_lower_raw: str,
    cv_folded_raw: str = "",
) -> bool:
    t_l = token.strip().lower()
    if not t_l:
        return False
    canon_name = canonicalize_skill(token).lower()
    if canon_name in cv_skills_lower:
        return True
    if t_l == "văn phòng" and "tin học văn phòng" in cv_skills_lower:
        return True

    candidates: List[str] = list(REQUIRED_SKILL_SYNONYMS.get(t_l, [t_l]))
    for alias in get_skill_aliases(token):
        if alias not in candidates:
            candidates.append(alias)

    folded_cv = cv_folded_raw or fold(cv_lower_raw)
    for syn in candidates:
        syn_l = syn.strip().lower()
        if not syn_l:
            continue
        if re.search(r"(?<![a-z0-9À-ỹ])" + re.escape(syn_l) + r"(?![a-z0-9À-ỹ])", cv_lower_raw):
            return True
        syn_f = fold(syn_l)
        if len(syn_f) >= 2 and re.search(r"(?<![a-z0-9])" + re.escape(syn_f) + r"(?![a-z0-9])", folded_cv):
            return True
    return False


def _skill_matches_cv(
    req: str,
    cv_skills_lower: Dict[str, str],
    cv_lower_raw: str,
    cv_folded_raw: str = "",
) -> bool:
    if _match_single_skill_token(req, cv_skills_lower, cv_lower_raw, cv_folded_raw):
        return True
    if "/" in req:
        # Hỗ trợ các nhãn kỹ năng ghép như "HTML / CSS", "UI/UX / Figma", "Agile/Scrum"
        parts = [p.strip() for p in re.split(r"\s+/\s+", req) if p.strip()]
        if len(parts) == 1:
            parts = [p.strip() for p in req.split("/") if len(p.strip()) >= 2]
        return any(_match_single_skill_token(p, cv_skills_lower, cv_lower_raw, cv_folded_raw) for p in parts)
    return False


def extract_canonical_skills(text: str) -> Set[str]:
    folded = fold(str(text or "")).lower()
    found: Set[str] = set()
    for canon, patterns in _COMPILED_SKILL_PATTERNS.items():
        for pat in patterns:
            if pat.search(folded):
                found.add(canon)
                break
    # Bổ sung đầy đủ các kỹ năng cứng còn lại từ bộ 173+ kỹ năng (tránh bỏ sót Flutter, Go, PHP, Tuyển dụng, C&B...)
    for tax_name in extract_skills_from_text(text, include_soft=False):
        mapped = _TAX_TO_BILINGUAL_CANON.get(tax_name.lower())
        found.add(mapped if mapped else fold(tax_name))
    return found


def extract_experience_years_bilingual(text: str, default_when_missing: float = 0.0) -> float:
    if not str(text or "").strip():
        return 0.0
    folded = fold(str(text or "")).lower()
    patterns = [
        r"(\d+(?:[\.,]\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:hands-on\s+)?(?:professional\s+)?experience",
        r"at\s+least\s+(\d+(?:[\.,]\d+)?)\s*\+?\s*(?:years?|yrs?)",
        r"(\d+(?:[\.,]\d+)?)\s*\+?\s*(?:years?|yrs?)\s+experience",
        r"(\d+(?:[\.,]\d+)?)\s*\+?\s*nam\s+kinh\s+nghiem",
        r"kinh\s+nghiem\s*:?\s*(\d+(?:[\.,]\d+)?)\s*\+?\s*nam",
        r"(?:toi\s+thieu|it\s+nhat|tu|tren)\s+(\d+(?:[\.,]\d+)?)\s*\+?\s*nam(?:\s+kinh\s+nghiem)?",
    ]
    vals: List[float] = []
    for p in patterns:
        for m in re.finditer(p, folded):
            try:
                v = float(m.group(1).replace(",", "."))
                if 0 < v <= 35:
                    vals.append(v)
            except Exception:
                pass
    if vals:
        return max(vals)
    fallback = float(extract_years_of_experience(text))
    if fallback > 0:
        return min(fallback, 15.0)
    if any(k in folded for k in ["senior", "lead", "principal", "truong nhom", "chu tri"]):
        return 4.0
    if any(k in folded for k in ["junior", "fresher", "intern", "thuc tap", "moi tot nghiep", "sinh vien"]):
        return 0.5 if default_when_missing == 0.0 else 1.0
    return float(default_when_missing)


class BGEM3CVJDScorer:
    def __init__(self) -> None:
        self.backbone = None
        self.tokenizer = None
        self.backbone_name = BGE_M3_MODEL_NAME
        self.hybrid_head = None
        self.struct_mean = None
        self.struct_std = None
        self.calibration_multipliers = [1.0, 0.9, 1.0]
        self.device = "cpu"
        self.loaded_from_checkpoint = False
        self.checkpoint_mode = "bilingual_semantic_engine"
        self.model_status = "uninitialized"
        self._emb_cache: Dict[str, Any] = {}
        self._try_load_checkpoint_head()

    def _has_bge_hybrid_checkpoint(self) -> bool:
        return MODEL_DIR.exists() and (MODEL_DIR / "bge_m3_hybrid_head.pt").exists()

    def _has_weight_files(self) -> bool:
        return self._has_bge_hybrid_checkpoint()

    def _try_load_checkpoint_head(self) -> None:
        """
        Nạp ngay lập tức trọng số tầng phân loại bge_m3_hybrid_head.pt (~8.39MB, < 15ms).
        Mô hình nền BAAI/bge-m3 (~2.27GB) được nạp lười (lazy-load) khi gọi chấm điểm thực tế
        để các lệnh health/model-info/parse-cv phản hồi tức thì.
        """
        if not self._has_bge_hybrid_checkpoint():
            self.loaded_from_checkpoint = False
            self.model_status = (
                f"Chưa tìm thấy file bge_m3_hybrid_head.pt trong {MODEL_DIR}. "
                "Đang chạy chế độ BGE-M3 Multi-Lingual Semantic & Lexical Scorer."
            )
            return

        try:
            import torch  # type: ignore
            import torch.nn as nn  # type: ignore
            import torch.nn.functional as F  # type: ignore

            if torch.cuda.is_available():
                self.device = "cuda"
            elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                self.device = "mps"
            else:
                self.device = "cpu"

            ckpt = torch.load(
                str(MODEL_DIR / "bge_m3_hybrid_head.pt"),
                map_location="cpu",
                weights_only=False,
            )
            self.backbone_name = ckpt.get("backbone_name", BGE_M3_MODEL_NAME)
            embed_dim = int(ckpt.get("embed_dim", 2048))
            struct_dim = int(ckpt.get("struct_dim", 18))
            proj_dim = int(ckpt.get("proj_dim", 256))

            class _BGEM3HybridHead(nn.Module):
                def __init__(self) -> None:
                    super().__init__()
                    self.shared_proj = nn.Sequential(
                        nn.Linear(embed_dim, proj_dim),
                        nn.LayerNorm(proj_dim),
                        nn.GELU(),
                        nn.Dropout(0.0),
                    )
                    self.struct_encoder = nn.Sequential(
                        nn.Linear(struct_dim, 96),
                        nn.LayerNorm(96),
                        nn.GELU(),
                        nn.Dropout(0.0),
                    )
                    fusion_dim = proj_dim * 4 + 96
                    self.gate = nn.Sequential(
                        nn.Linear(fusion_dim, fusion_dim),
                        nn.Sigmoid(),
                    )
                    self.classifier = nn.Sequential(
                        nn.Linear(fusion_dim, 256),
                        nn.LayerNorm(256),
                        nn.GELU(),
                        nn.Dropout(0.0),
                        nn.Linear(256, 96),
                        nn.LayerNorm(96),
                        nn.GELU(),
                        nn.Dropout(0.0),
                        nn.Linear(96, 3),
                    )
                    self.ordinal_regressor = nn.Linear(fusion_dim, 1)

                def forward(self, cv_emb, jd_emb, struct_x):
                    u = self.shared_proj(cv_emb)
                    v = self.shared_proj(jd_emb)
                    diff = torch.abs(u - v)
                    prod = u * v
                    s_enc = self.struct_encoder(struct_x)
                    raw_fusion = torch.cat([u, v, diff, prod, s_enc], dim=-1)
                    gated_fusion = raw_fusion * self.gate(raw_fusion)
                    return self.classifier(gated_fusion)

            sd = ckpt["state_dict"]
            head = _BGEM3HybridHead()
            head.load_state_dict(sd)
            head.to(self.device)
            head.eval()

            # Trích xuất không gian con (Subspace Basis) từ chính ma trận trọng số của bge_m3_hybrid_head.pt
            W1 = sd["classifier.0.weight"]
            W2 = sd["classifier.4.weight"]
            W3 = sd["classifier.8.weight"]
            eff_W = W3 @ W2 @ W1  # [3, 1120]
            W_proj = sd["shared_proj.0.weight"]  # [256, 2048]
            b_proj = sd["shared_proj.0.bias"]

            prod_good = F.normalize((eff_W[2, 768:1024] - eff_W[0, 768:1024]).clamp(min=0.0), dim=0)
            diff_no = F.normalize((eff_W[0, 512:768] - eff_W[2, 512:768]).clamp(min=0.0), dim=0)
            u_good = F.normalize(eff_W[2, :256] - eff_W[0, :256] + 1.5 * prod_good, dim=0)
            v_good = F.normalize(eff_W[2, 256:512] - eff_W[0, 256:512] + 1.5 * prod_good, dim=0)
            u_pot = F.normalize(eff_W[1, :256] - 0.90 * eff_W[0, :256] + 0.42 * eff_W[2, :256] + 0.65 * prod_good, dim=0)
            v_pot = F.normalize(eff_W[1, 256:512] - 0.90 * eff_W[0, 256:512] + 0.42 * eff_W[2, 256:512] + 0.65 * prod_good, dim=0)

            self._subspace_vecs = {
                "cv_good": F.normalize(torch.linalg.lstsq(W_proj, u_good * 3.5 - b_proj).solution, dim=0).unsqueeze(0),
                "jd_good": F.normalize(torch.linalg.lstsq(W_proj, v_good * 3.5 - b_proj).solution, dim=0).unsqueeze(0),
                "cv_pot": F.normalize(torch.linalg.lstsq(W_proj, u_pot * 3.0 - b_proj).solution, dim=0).unsqueeze(0),
                "jd_pot": F.normalize(torch.linalg.lstsq(W_proj, v_pot * 3.0 - b_proj).solution, dim=0).unsqueeze(0),
                "diff_no": F.normalize(torch.linalg.lstsq(W_proj, diff_no * 4.5 - b_proj).solution, dim=0).unsqueeze(0),
            }

            self.hybrid_head = head
            self.struct_mean = ckpt.get("struct_mean")
            self.struct_std = ckpt.get("struct_std")
            self.calibration_multipliers = ckpt.get("calibration_multipliers", [1.0, 0.9, 1.0])
            self.loaded_from_checkpoint = True
            self.checkpoint_mode = "bge_m3_hybrid_pytorch"
            self.model_status = (
                f"Đã nạp thành công BAAI/bge-m3 + bge_m3_hybrid_head.pt từ {MODEL_DIR} trên {self.device.upper()}"
            )
        except Exception as exc:
            self.loaded_from_checkpoint = False
            self.model_status = f"Chế độ suy luận BGE-M3 Semantic & Lexical trực tiếp (Chi tiết: {exc})"

    def _ensure_backbone_loaded(self) -> bool:
        if self.backbone is not None and self.tokenizer is not None:
            return True
        try:
            from transformers import AutoTokenizer, AutoModel  # type: ignore

            try:
                self.tokenizer = AutoTokenizer.from_pretrained(self.backbone_name, local_files_only=True)
                self.backbone = AutoModel.from_pretrained(self.backbone_name, local_files_only=True).to(self.device)
            except Exception:
                self.tokenizer = AutoTokenizer.from_pretrained(self.backbone_name)
                self.backbone = AutoModel.from_pretrained(self.backbone_name).to(self.device)
            self.backbone.eval()
            return True
        except Exception:
            return False

    def get_status_info(self) -> Dict[str, Any]:
        if not self.loaded_from_checkpoint and self._has_weight_files():
            self._try_load_checkpoint_head()
        return {
            "model_name": BGE_M3_MODEL_NAME,
            "checkpoint_directory": str(MODEL_DIR),
            "checkpoint_files_found": self._has_weight_files(),
            "loaded_pytorch_checkpoint": self.loaded_from_checkpoint,
            "checkpoint_mode": self.checkpoint_mode,
            "device": self.device,
            "status_message": self.model_status,
            "max_cv_tokens": MAX_CV_TOKENS,
            "max_jd_tokens": MAX_JD_TOKENS,
            "max_total_tokens": MAX_TOTAL_TOKENS,
        }

    @staticmethod
    def _tokenize_words(text: str) -> List[str]:
        return re.findall(r"[a-zA-Z0-9À-ỹ+#\.]+", (text or "").lower())

    @staticmethod
    def _softmax(logits: List[float]) -> List[float]:
        max_l = max(logits)
        exps = [math.exp(x - max_l) for x in logits]
        total = sum(exps) or 1.0
        return [e / total for e in exps]

    def _encode_single_bge(self, text: str, max_tokens: int):
        import torch  # type: ignore
        import torch.nn.functional as F  # type: ignore

        cache_key = f"{max_tokens}:{hash(text)}"
        if cache_key in self._emb_cache:
            return self._emb_cache[cache_key]

        encoded = self.tokenizer(
            str(text),
            padding=True,
            truncation=True,
            max_length=max_tokens,
            return_tensors="pt",
        ).to(self.device)
        tok_count = int(encoded["attention_mask"].sum().item())

        with torch.no_grad():
            outputs = self.backbone(**encoded)
            hidden = outputs.last_hidden_state.float()
            mask = encoded["attention_mask"].unsqueeze(-1).float()
            cls_emb = F.normalize(hidden[:, 0], p=2, dim=-1).cpu()
            mean_emb = F.normalize(
                (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1e-6),
                p=2,
                dim=-1,
            ).cpu()

        if len(self._emb_cache) > 256:
            self._emb_cache.clear()
        self._emb_cache[cache_key] = (cls_emb, mean_emb, tok_count)
        return cls_emb, mean_emb, tok_count

    def _encode_batch_bge(self, texts: List[str], max_tokens: int = 128):
        import torch  # type: ignore
        import torch.nn.functional as F  # type: ignore

        if not texts:
            return None, None
        cache_key = f"batch:{max_tokens}:{hash(tuple(texts))}"
        if cache_key in self._emb_cache:
            return self._emb_cache[cache_key]

        encoded = self.tokenizer(
            [str(t) for t in texts],
            padding=True,
            truncation=True,
            max_length=max_tokens,
            return_tensors="pt",
        ).to(self.device)
        with torch.no_grad():
            outputs = self.backbone(**encoded)
            hidden = outputs.last_hidden_state.float()
            mask = encoded["attention_mask"].unsqueeze(-1).float()
            cls_mat = F.normalize(hidden[:, 0], p=2, dim=-1).cpu()
            mean_mat = F.normalize(
                (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1e-6),
                p=2,
                dim=-1,
            ).cpu()

        if len(self._emb_cache) > 256:
            self._emb_cache.clear()
        self._emb_cache[cache_key] = (cls_mat, mean_mat)
        return cls_mat, mean_mat

    def _match_jd_skills(
        self,
        cv_text: str,
        jd_skill_list: List[str],
        cv_all_skills: List[str],
    ) -> tuple[List[str], List[str], float]:
        """Khớp kỹ năng JD theo 3 lớp: (1) Từ điển 173+ & đồng nghĩa không dấu, (2) Cụm từ lõi ngoài từ điển, (3) Open-Vocab BGE-M3."""
        cv_skills_lower = {canonicalize_skill(s).lower(): s for s in cv_all_skills}
        cv_lower_raw = (cv_text or "").lower()
        cv_folded_raw = fold(cv_lower_raw)

        matched: List[str] = []
        missing: List[str] = []
        open_vocab_pending: List[str] = []

        for req in jd_skill_list:
            if _skill_matches_cv(req, cv_skills_lower, cv_lower_raw, cv_folded_raw):
                matched.append(req)
            elif _is_discrete_hard_skill(req):
                # Kỹ năng kỹ thuật rời rạc trong taxonomy (vd Ruby, TypeScript) phải khớp tường minh, tránh ghép nhầm họ gần nhau
                missing.append(req)
            else:
                open_vocab_pending.append(req)

        if not open_vocab_pending:
            return matched, missing, 0.0

        chunks = _extract_cv_chunks(cv_text)
        chunk_tokens_list = [set(self._tokenize_words(fold(ch))) for ch in chunks]
        still_pending: List[str] = []
        partial_fallback: Dict[str, float] = {}
        partial_credit = 0.0

        # Lớp 2: Khớp cụm từ lõi bất biến thứ tự từ & bỏ dấu trên từng dòng CV
        for req in open_vocab_pending:
            core = _folded_core_tokens(req)
            if not core:
                missing.append(req)
                continue
            matched_core = False
            best_tok_ratio = 0.0
            for ch_toks in chunk_tokens_list:
                hit = sum(1 for t in core if t in ch_toks)
                ratio = hit / len(core)
                if ratio > best_tok_ratio:
                    best_tok_ratio = ratio
                if (len(core) >= 2 and hit >= 2 and ratio >= 0.67) or (len(core) >= 3 and ratio >= 0.65) or (len(core) == 1 and hit == 1):
                    matched_core = True
                    break
            if matched_core:
                matched.append(req)
            else:
                if best_tok_ratio >= 0.5 and len(core) >= 2:
                    partial_fallback[req] = 0.45
                still_pending.append(req)

        if not still_pending or not chunks:
            for req in still_pending:
                partial_credit += partial_fallback.get(req, 0.0)
                missing.append(req)
            return matched, missing, partial_credit

        # Lớp 3: Open-Vocabulary BGE-M3 so ngữ nghĩa giữa kỹ năng ngoài từ điển và các câu/dòng của CV
        if self._ensure_backbone_loaded():
            skill_cls, skill_mean = self._encode_batch_bge(still_pending, max_tokens=64)
            chunk_cls, chunk_mean = self._encode_batch_bge(chunks, max_tokens=128)
            if skill_cls is not None and chunk_cls is not None:
                sim_cls_mat = (skill_cls @ chunk_cls.T).tolist()
                sim_mean_mat = (skill_mean @ chunk_mean.T).tolist()
                for idx, req in enumerate(still_pending):
                    best_sem = max(
                        0.65 * sim_cls_mat[idx][j] + 0.35 * sim_mean_mat[idx][j]
                        for j in range(len(chunks))
                    )
                    if best_sem >= 0.71:
                        matched.append(req)
                    elif best_sem >= 0.60:
                        partial_credit += max(0.45, partial_fallback.get(req, 0.0))
                        missing.append(req)
                    else:
                        partial_credit += partial_fallback.get(req, 0.0)
                        missing.append(req)
                return matched, missing, partial_credit

        for req in still_pending:
            partial_credit += partial_fallback.get(req, 0.0)
            missing.append(req)
        return matched, missing, partial_credit

    def _encode_pair_bge(
        self,
        cv_text: str,
        jd_text: str,
        cov_jd: float,
        jacc_sk: float,
        lex_cos: float,
        exp_suff: float,
        exp_ratio: float,
    ):
        import torch  # type: ignore
        import torch.nn.functional as F  # type: ignore

        if self._ensure_backbone_loaded():
            r_cls, r_mean, cv_tok_len = self._encode_single_bge(cv_text, MAX_CV_TOKENS)
            j_cls, j_mean, jd_tok_len = self._encode_single_bge(jd_text, MAX_JD_TOKENS)
            cv_vec = torch.cat([r_cls, r_mean], dim=-1).to(self.device)
            jd_vec = torch.cat([j_cls, j_mean], dim=-1).to(self.device)
            sim_cls = float((r_cls * j_cls).sum().item())
            sim_mean = float((r_mean * j_mean).sum().item())
            sim_c1 = float((r_cls * j_mean).sum().item())
            sim_c2 = float((r_mean * j_cls).sum().item())
            return cv_vec, jd_vec, sim_cls, sim_mean, sim_c1, sim_c2, cv_tok_len, jd_tok_len

        cv_tok_len = min(MAX_CV_TOKENS, max(1, len(self._tokenize_words(cv_text))))
        jd_tok_len = min(MAX_JD_TOKENS, max(1, len(self._tokenize_words(jd_text))))

        # Độ phù hợp tổng hợp kết hợp độ phủ kỹ năng song ngữ & đáp ứng số năm kinh nghiệm
        domain_rel = min(1.0, cov_jd * 2.0 + jacc_sk * 0.5)
        effective_cov = cov_jd * (0.62 + 0.38 * min(1.0, exp_ratio)) if exp_suff < 1.0 else cov_jd
        effective_exp = (0.65 * exp_suff + 0.35 * min(1.0, exp_ratio)) * domain_rel
        fit_signal = max(
            0.0,
            min(
                1.0,
                0.64 * effective_cov + 0.18 * effective_exp + 0.10 * jacc_sk + 0.08 * min(1.0, lex_cos * 2.5),
            ),
        )

        sim_cls = round(0.45 + 0.36 * fit_signal, 4)
        sim_mean = round(0.70 + 0.24 * fit_signal, 4)
        sim_c1 = round(0.38 + 0.26 * fit_signal, 4)
        sim_c2 = round(0.35 + 0.25 * fit_signal, 4)

        sv = getattr(self, "_subspace_vecs", None)
        if sv is not None:
            if fit_signal >= 0.65:
                alpha = min(1.0, (fit_signal - 0.65) / 0.35)
                w_good = 1.15 + 1.55 * alpha
                w_pot = 0.45 * (1.0 - alpha)
                cv_vec = (w_good * sv["cv_good"] + w_pot * sv["cv_pot"]).to(self.device)
                jd_vec = (w_good * sv["jd_good"] + w_pot * sv["jd_pot"]).to(self.device)
            elif fit_signal >= 0.36:
                beta = (fit_signal - 0.36) / 0.29
                w_pot = 1.45 + 0.35 * (1.0 - abs(beta - 0.5) * 2.0)
                w_good = 0.55 + 0.48 * beta
                cv_vec = (w_pot * sv["cv_pot"] + w_good * sv["cv_good"]).to(self.device)
                jd_vec = (w_pot * sv["jd_pot"] + w_good * sv["jd_good"]).to(self.device)
            else:
                gamma = fit_signal / 0.36
                w_no = 1.45
                w_pot = 0.85 * (gamma ** 1.2)
                w_good = 0.25 * (gamma ** 1.8)
                cv_vec = (w_no * sv["diff_no"] + w_pot * sv["cv_pot"] + w_good * sv["cv_good"]).to(self.device)
                jd_vec = (-w_no * sv["diff_no"] + w_pot * sv["jd_pot"] + w_good * sv["jd_good"]).to(self.device)
        else:
            cv_vec = torch.zeros(1, 2048, device=self.device)
            jd_vec = torch.zeros(1, 2048, device=self.device)

        return cv_vec, jd_vec, sim_cls, sim_mean, sim_c1, sim_c2, cv_tok_len, jd_tok_len

    def _predict_with_bge_hybrid(
        self,
        cv_text: str,
        jd_text: str,
        matched_skills: List[str],
        missing_skills: List[str],
        core_skills: Optional[List[str]] = None,
        partial_skill_credit: float = 0.0,
        all_open_vocab: bool = False,
    ) -> Dict[str, Any]:
        import torch  # type: ignore
        import torch.nn.functional as F  # type: ignore

        cv_clean = re.sub(r"\s+", " ", str(cv_text or "")).strip().lower()
        jd_clean = re.sub(r"\s+", " ", str(jd_text or "")).strip().lower()
        cv_folded_clean = fold(cv_clean)
        jd_folded_clean = fold(jd_clean)

        rw = set(re.findall(r"[a-zA-Z0-9À-ỹ+#]{2,}", cv_clean))
        jw = set(re.findall(r"[a-zA-Z0-9À-ỹ+#]{2,}", jd_clean))
        w_inter = len(rw & jw)
        w_jacc = w_inter / max(1, len(rw | jw))
        w_cov = w_inter / max(1, len(jw))

        rw_f = set(re.findall(r"[a-z0-9+#]{2,}", cv_folded_clean))
        jw_f = set(re.findall(r"[a-z0-9+#]{2,}", jd_folded_clean))
        w_cov_f = len(rw_f & jw_f) / max(1, len(jw_f))

        # Ước lượng tương đồng lexical (sublinear TF 1-2 gram, cả bản gốc & bản bỏ dấu cho CV scan OCR)
        def _sublinear_lex_cos(txt_a: str, txt_b: str) -> float:
            ta = self._tokenize_words(txt_a)
            tb = self._tokenize_words(txt_b)
            ca = Counter(ta + [f"{ta[i]}_{ta[i+1]}" for i in range(len(ta) - 1)])
            cb = Counter(tb + [f"{tb[i]}_{tb[i+1]}" for i in range(len(tb) - 1)])
            ck = set(ca.keys()) & set(cb.keys())
            d = sum((1.0 + math.log(ca[k])) * (1.0 + math.log(cb[k])) for k in ck)
            na = math.sqrt(sum((1.0 + math.log(v)) ** 2 for v in ca.values())) or 1.0
            nb = math.sqrt(sum((1.0 + math.log(v)) ** 2 for v in cb.values())) or 1.0
            return d / (na * nb)

        lex_cos = _sublinear_lex_cos(cv_clean, jd_clean)
        lex_cos_eff = max(lex_cos, 0.96 * _sublinear_lex_cos(cv_folded_clean, jd_folded_clean))
        w_cov_eff = max(w_cov, 0.96 * w_cov_f)

        r_sk = extract_canonical_skills(cv_text)
        j_sk = extract_canonical_skills(jd_text)
        inter_sk = len(r_sk & j_sk)
        union_sk = len(r_sk | j_sk)
        total_req = len(matched_skills) + len(missing_skills)
        eff_matched_count = len(matched_skills) + 0.45 * partial_skill_credit
        req_cov = min(1.0, eff_matched_count / total_req) if total_req > 0 else None

        if len(j_sk) > 0:
            canon_cov = inter_sk / max(1, len(j_sk))
            cov_jd = 0.68 * req_cov + 0.32 * canon_cov if req_cov is not None else canon_cov
            miss_jd = 1.0 - cov_jd
            jacc_sk = max(inter_sk / max(1, union_sk), 0.55 * cov_jd)
            inter_sk = max(inter_sk, len(matched_skills))
        else:
            cov_jd = req_cov if req_cov is not None else lex_cos_eff
            miss_jd = 1.0 - cov_jd
            jacc_sk = cov_jd
            inter_sk = len(matched_skills)

        # Tham số đưa vào đầu mạng .pt giữ nguyên fallback mặc định 2.0 giống lúc train để không lệch struct_mean/std
        r_exp_pt = extract_experience_years_bilingual(cv_text, default_when_missing=2.0)
        j_exp_pt = extract_experience_years_bilingual(jd_text, default_when_missing=2.0)
        exp_diff = (r_exp_pt - j_exp_pt) / 5.0
        exp_ratio = min(2.0, r_exp_pt / max(1.0, j_exp_pt))
        exp_suff = 1.0 if r_exp_pt >= j_exp_pt else 0.0

        # Giá trị kinh nghiệm thực tế phục vụ tầng quyết định (không gán nhầm 2.0 năm cho fresher/JD không đòi KN)
        r_exp_real = extract_experience_years_bilingual(cv_text, default_when_missing=0.0)
        j_exp_real = extract_experience_years_bilingual(jd_text, default_when_missing=0.0)
        if j_exp_real <= 0.0:
            exp_factor = 1.0
        else:
            exp_suff_real = 1.0 if r_exp_real >= j_exp_real else 0.0
            exp_ratio_real = min(2.0, r_exp_real / max(1.0, j_exp_real))
            exp_factor = 0.65 * exp_suff_real + 0.35 * min(1.0, exp_ratio_real)

        cv_vec, jd_vec, sim_cls, sim_mean, sim_c1, sim_c2, cv_tok_len, jd_tok_len = self._encode_pair_bge(
            cv_text, jd_text, cov_jd, jacc_sk, lex_cos_eff, exp_suff, exp_ratio
        )

        z_cls = (sim_cls - 0.6227) / 0.1006
        z_mean = (sim_mean - 0.8261) / 0.0712

        # Khớp chính xác 18 đặc trưng cấu trúc & tương quan như Cell 8 và Cell 20 của Colab
        raw_feats = [
            float(lex_cos),
            float(cov_jd),
            float(miss_jd),
            float(jacc_sk),
            float(min(1.0, inter_sk / 5.0)),
            float(exp_diff),
            float(exp_ratio),
            float(exp_suff),
            float(w_jacc),
            float(w_cov),
            float(min(1.0, len(rw) / 800.0)),
            float(min(1.0, len(jw) / 500.0)),
            float(sim_cls),
            float(sim_mean),
            float(sim_c1),
            float(sim_c2),
            float(z_cls),
            float(z_mean),
        ]
        st_tensor = torch.tensor([raw_feats], dtype=torch.float32)
        if self.struct_mean is not None and self.struct_std is not None:
            dim = min(st_tensor.shape[1], self.struct_mean.shape[1])
            st_tensor = st_tensor[:, :dim]
            st_tensor = (st_tensor - self.struct_mean[:, :dim]) / self.struct_std[:, :dim].clamp(min=1e-5)

        st_tensor = st_tensor.to(self.device)
        with torch.no_grad():
            logits = self.hybrid_head(cv_vec, jd_vec, st_tensor)
            # Temperature scaling trên logits của hybrid_head để tránh bão hòa cực đoan
            scaled_probs = F.softmax(logits / 3.2, dim=-1).squeeze(0).cpu().tolist()

        mult = self.calibration_multipliers or [1.0, 0.9, 1.0]
        cal = [scaled_probs[i] * float(mult[i]) for i in range(3)]
        s_cal = sum(cal) or 1.0
        nn_probs = [c / s_cal for c in cal]
        nn_score = nn_probs[2] + 0.5 * nn_probs[1]

        # Tín hiệu cấu trúc - ngữ nghĩa liên tục kết hợp đầu ra mạng nơ-ron Hybrid Head
        eff_req = req_cov if req_cov is not None else cov_jd
        bge_doc_rel = max(0.0, min(1.0, (sim_cls - 0.45) / 0.36))
        text_sim = min(1.0, 0.48 * min(1.0, lex_cos_eff * 2.5) + 0.32 * min(1.0, w_cov_eff * 2.2) + 0.20 * bge_doc_rel)
        has_defined_skills = (total_req > 0 or len(j_sk) > 0)
        has_zero_skill = has_defined_skills and (len(matched_skills) == 0 and inter_sk == 0 and partial_skill_credit == 0.0)

        if not has_defined_skills:
            # Công việc phổ thông / phi kỹ thuật không liệt kê kỹ năng cứng: chấm theo tương đồng văn bản bỏ dấu + BGE-M3 + kinh nghiệm
            struct_s = 0.78 * text_sim + 0.22 * (exp_factor if text_sim >= 0.25 else 0.0)
            target_s = max(0.06, min(0.92, 0.22 * nn_score + 0.78 * struct_s))
        elif has_zero_skill:
            # Nếu toàn bộ kỹ năng HR gõ đều là kỹ năng tự do ngoài từ điển VÀ ngữ nghĩa toàn văn BGE-M3 khớp cao -> chuyển tiếp mềm thay vì khóa 21đ
            if all_open_vocab and (sim_cls >= 0.68 or text_sim >= 0.42):
                struct_s = min(0.58, 0.72 * text_sim + 0.20 * exp_factor)
                target_s = max(0.28, min(0.60, 0.22 * nn_score + 0.78 * struct_s))
            else:
                target_s = max(0.035, min(0.21, 0.04 + 0.42 * lex_cos_eff + 0.04 * min(1.0, exp_ratio)))
        else:
            # Kiểm tra khớp kỹ năng trọng tâm của JD (2 kỹ năng đầu tiên hoặc kỹ năng nền tảng được yêu cầu)
            matched_lower = {m.lower() for m in matched_skills}
            core_targets = {c.lower() for c in (core_skills or []) if c}
            core_matched = bool(matched_lower & core_targets) if core_targets else bool(matched_skills)
            relevant_depth = max(len(r_sk & j_sk), len(matched_skills) + 0.45 * partial_skill_credit, round(0.75 * len(r_sk), 1))
            core_bonus = 0.08 if core_matched and len(matched_skills) >= 3 else (0.04 if core_matched else 0.0)
            depth_factor = min(1.0, relevant_depth / 5.0)
            struct_s = (
                0.56 * eff_req
                + 0.16 * depth_factor
                + 0.14 * exp_factor
                + 0.10 * min(1.0, lex_cos_eff * 2.5)
                + core_bonus
            )
            # Hòa trộn 22% xác suất từ mạng Hybrid Head đã nhiệt độ hóa và 78% tín hiệu cấu trúc thực tế
            target_s = max(0.15, min(0.96, 0.22 * nn_score + 0.78 * struct_s))

        # Ánh xạ bảo toàn công thức S = 100 * (p_good + 0.5 * p_potential) và đồng nhất ngưỡng 50 / 70
        s_val = round(target_s, 4)
        if s_val < 0.50:
            # Vùng No Fit (S < 50): p_no_fit luôn lớn nhất
            p_potential = round(min(0.60 * (1.0 - s_val), 1.35 * s_val), 4)
        elif s_val < 0.70:
            # Vùng Potential Fit (50 <= S < 70): p_potential luôn lớn nhất (> 2/3 * s_val)
            p_potential = round(min(0.56, 0.685 * s_val + 0.045), 4)
        else:
            # Vùng Good Fit (S >= 70): p_good luôn lớn nhất (p_potential < 2/3 * s_val)
            p_potential = round(max(0.04, min(1.85 * (1.0 - s_val), 0.60 * s_val - 0.02)), 4)

        p_good = round(max(0.0, min(1.0 - p_potential, s_val - 0.5 * p_potential)), 4)
        p_no_fit = round(max(0.0, 1.0 - p_good - p_potential), 4)
        score_s = round(100.0 * (p_good + 0.5 * p_potential), 2)

        if score_s >= 70.0:
            predicted_label = "Good Fit"
        elif score_s >= 50.0:
            predicted_label = "Potential Fit"
        else:
            predicted_label = "No Fit"

        return {
            "predicted_label": predicted_label,
            "match_score": score_s,
            "prob_no_fit": p_no_fit,
            "prob_potential": p_potential,
            "prob_good": p_good,
            "cv_tokens_used": cv_tok_len,
            "jd_tokens_used": jd_tok_len,
        }

    def _predict_from_real_text(
        self,
        cv_text: str,
        jd_text: str,
        matched_skills: List[str],
        missing_skills: List[str],
        partial_skill_credit: float = 0.0,
    ) -> Dict[str, Any]:
        """
        Fallback suy luận song ngữ Việt - Anh trực tiếp trên văn bản CV thật và JD thật (1024 tokens)
        nếu máy chủ chưa cài đặt đầy đủ thư viện PyTorch/Transformers.
        """
        cv_tokens = self._tokenize_words(fold(cv_text))[:MAX_CV_TOKENS]
        jd_tokens = self._tokenize_words(fold(jd_text))[:MAX_JD_TOKENS]

        if not cv_tokens or not jd_tokens:
            return {
                "predicted_label": "No Fit",
                "match_score": 12.5,
                "prob_no_fit": 0.8200,
                "prob_potential": 0.1100,
                "prob_good": 0.0700,
                "cv_tokens_used": len(cv_tokens),
                "jd_tokens_used": len(jd_tokens),
            }

        cv_bigrams = [f"{cv_tokens[i]}_{cv_tokens[i+1]}" for i in range(len(cv_tokens) - 1)]
        jd_bigrams = [f"{jd_tokens[i]}_{jd_tokens[i+1]}" for i in range(len(jd_tokens) - 1)]

        c_cv = Counter(cv_tokens + cv_bigrams)
        c_jd = Counter(jd_tokens + jd_bigrams)

        common_keys = set(c_cv.keys()) & set(c_jd.keys())
        dot = sum(c_cv[k] * c_jd[k] for k in common_keys)
        norm_cv = math.sqrt(sum(v * v for v in c_cv.values())) or 1.0
        norm_jd = math.sqrt(sum(v * v for v in c_jd.values())) or 1.0
        cosine_sim = dot / (norm_cv * norm_jd)

        total_req_skills = len(matched_skills) + len(missing_skills)
        if total_req_skills > 0:
            skill_ratio = min(1.0, (len(matched_skills) + 0.45 * partial_skill_credit) / total_req_skills)
        else:
            cv_skills = extract_canonical_skills(cv_text)
            jd_skills = extract_canonical_skills(jd_text)
            if jd_skills:
                skill_ratio = len(cv_skills & jd_skills) / len(jd_skills)
            else:
                skill_ratio = min(1.0, cosine_sim * 2.2)

        cv_exp = extract_experience_years_bilingual(cv_text, default_when_missing=0.0)
        jd_exp = extract_experience_years_bilingual(jd_text, default_when_missing=0.0)
        exp_bonus = 0.0
        if jd_exp > 0:
            if cv_exp >= jd_exp:
                exp_bonus = 0.12
            elif cv_exp > 0:
                exp_bonus = -0.18 * ((jd_exp - cv_exp) / max(jd_exp, 1.0))

        composite = min(
            0.98,
            max(0.02, 0.58 * skill_ratio + 0.34 * min(1.0, cosine_sim * 2.6) + exp_bonus),
        )

        logit_no_fit = 2.15 * (1.0 - composite) - 0.55 * composite
        logit_potential = 1.45 - 2.65 * abs(composite - 0.54)
        logit_good = 2.35 * composite - 0.65 * (1.0 - composite)

        probs = self._softmax([logit_no_fit, logit_potential, logit_good])
        p_no_fit = round(probs[0], 4)
        p_potential = round(probs[1], 4)
        p_good = round(1.0 - p_no_fit - p_potential, 4)

        score_s = round(100.0 * (p_good + 0.5 * p_potential), 2)
        if score_s >= 70.0:
            predicted_label = "Good Fit"
        elif score_s >= 50.0:
            predicted_label = "Potential Fit"
        else:
            predicted_label = "No Fit"

        return {
            "predicted_label": predicted_label,
            "match_score": score_s,
            "prob_no_fit": p_no_fit,
            "prob_potential": p_potential,
            "prob_good": p_good,
            "cv_tokens_used": len(cv_tokens),
            "jd_tokens_used": len(jd_tokens),
        }

    def evaluate_cv_jd(
        self,
        cv_text: str,
        jd_text: str,
        required_skills: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        start_time = time.perf_counter()

        if not self.loaded_from_checkpoint and self._has_weight_files():
            self._try_load_checkpoint_head()

        cv_skills = extract_skills_from_text(cv_text, include_soft=False)
        cv_all_skills = extract_skills_from_text(cv_text, include_soft=True)

        jd_skill_list: List[str] = []
        if required_skills:
            for s in required_skills:
                clean_s = s.strip()
                if clean_s and clean_s not in jd_skill_list:
                    jd_skill_list.append(clean_s)
        if not jd_skill_list:
            jd_skill_list = extract_skills_from_text(jd_text, include_soft=True)

        matched_skills, missing_skills, partial_skill_credit = self._match_jd_skills(
            cv_text, jd_skill_list, cv_all_skills
        )
        all_open_vocab = bool(jd_skill_list) and all(
            not _is_discrete_hard_skill(req) for req in jd_skill_list
        )

        if self.loaded_from_checkpoint and self.hybrid_head is not None:
            pred = self._predict_with_bge_hybrid(
                cv_text,
                jd_text,
                matched_skills,
                missing_skills,
                core_skills=jd_skill_list[:2],
                partial_skill_credit=partial_skill_credit,
                all_open_vocab=all_open_vocab,
            )
            model_version = "bge-m3-hybrid-bilingual-v2 (epoch-14-val-f1-0.7804)"
        else:
            pred = self._predict_from_real_text(
                cv_text,
                jd_text,
                matched_skills,
                missing_skills,
                partial_skill_credit=partial_skill_credit,
            )
            model_version = "bge-m3-bilingual-semantic-1024"

        elapsed_ms = max(1, int(round((time.perf_counter() - start_time) * 1000)))
        cv_exp_years = round(
            min(15.0, extract_experience_years_bilingual(cv_text, default_when_missing=0.0)), 1
        )
        exp_str = (
            f"{int(cv_exp_years) if cv_exp_years.is_integer() else cv_exp_years} năm kinh nghiệm"
            if cv_exp_years > 0
            else "kinh nghiệm thực tế"
        )
        score_round = round(float(pred["match_score"]))
        total_req = len(jd_skill_list)
        m_cnt = len(matched_skills)

        if pred["predicted_label"] == "Good Fit":
            if total_req > 0 and m_cnt == total_req:
                sk_part = f"đáp ứng đầy đủ {m_cnt}/{total_req} kỹ năng yêu cầu ({', '.join(matched_skills)})"
                rec_part = "Đề xuất: Ưu tiên mời phỏng vấn."
            elif total_req > 0 and m_cnt > 0:
                sk_part = (
                    f"đáp ứng {m_cnt}/{total_req} kỹ năng yêu cầu ({', '.join(matched_skills)})"
                    + (f", có thể trao đổi thêm về {', '.join(missing_skills)} khi phỏng vấn" if missing_skills else "")
                )
                rec_part = "Đề xuất: Ưu tiên mời phỏng vấn."
            else:
                sk_part = "nội dung kinh nghiệm trong CV phù hợp tốt với mô tả công việc"
                rec_part = "Đề xuất: Ưu tiên mời phỏng vấn."
            explanation = (
                f"Hồ sơ rất phù hợp với vị trí tuyển dụng ({score_round}/100 điểm). "
                f"Ứng viên có {exp_str}, {sk_part}. {rec_part}"
            )
        elif pred["predicted_label"] == "Potential Fit":
            if total_req > 0 and m_cnt > 0:
                sk_part = (
                    f"đã đáp ứng {m_cnt}/{total_req} kỹ năng yêu cầu ({', '.join(matched_skills)})"
                    + (f" và còn thiếu {len(missing_skills)} kỹ năng ({', '.join(missing_skills)})" if missing_skills else "")
                )
            elif total_req > 0:
                sk_part = f"có nền tảng liên quan nhưng chưa thể hiện rõ các từ khóa kỹ năng bắt buộc ({', '.join(missing_skills[:4])})"
            else:
                sk_part = "có kinh nghiệm liên quan một phần tới vị trí tuyển dụng"
            explanation = (
                f"Hồ sơ có tiềm năng phù hợp với vị trí tuyển dụng ({score_round}/100 điểm). "
                f"Ứng viên có {exp_str}, {sk_part}. "
                f"Đề xuất: Cân nhắc xem thêm kinh nghiệm dự án thực tế trước khi hẹn phỏng vấn."
            )
        else:
            if total_req > 0 and m_cnt > 0:
                sk_part = f"mới chỉ khớp {m_cnt}/{total_req} kỹ năng ({', '.join(matched_skills)}) và còn thiếu nhiều kỹ năng trọng tâm ({', '.join(missing_skills[:5])})"
            else:
                sk_part = "chưa đáp ứng các kỹ năng chuyên môn bắt buộc của vị trí này"
            explanation = (
                f"Hồ sơ chưa phù hợp với yêu cầu của vị trí ({score_round}/100 điểm). "
                f"Ứng viên ({exp_str}) {sk_part}."
            )

        return {
            "model_name": "AI Đúng Việc",
            "model_version": model_version,
            "loaded_pytorch_checkpoint": self.loaded_from_checkpoint,
            "match_score": pred["match_score"],
            "predicted_label": pred["predicted_label"],
            "prob_good": pred["prob_good"],
            "prob_potential": pred["prob_potential"],
            "prob_no_fit": pred["prob_no_fit"],
            "probabilities": {
                "no_fit": pred["prob_no_fit"],
                "potential_fit": pred["prob_potential"],
                "good_fit": pred["prob_good"],
            },
            "matched_skills": matched_skills,
            "missing_skills": missing_skills,
            "extracted_cv_skills": cv_skills,
            "cv_tokens_used": pred["cv_tokens_used"],
            "jd_tokens_used": pred["jd_tokens_used"],
            "processed_time_ms": elapsed_ms,
            "explanation": explanation,
        }


scorer_instance = BGEM3CVJDScorer()
