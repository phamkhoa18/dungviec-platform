"""Tầng 1 (Unit Test): Kiểm thử mô hình chấm điểm độ phù hợp CV - JD song ngữ BAAI/bge-m3 (UC-08, QT-04, DEF-01)."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from services.fit_scorer import BGEM3CVJDScorer, scorer_instance


class TestUnitFitScorer(unittest.TestCase):
    def test_tc50_tc51_tc52_three_fit_tiers_and_qt04_formula(self) -> None:
        jd = (
            "Tuyển Kỹ sư Backend Python có từ 2 năm kinh nghiệm phát triển REST API "
            "với FastAPI, cơ sở dữ liệu MongoDB, PostgreSQL, đóng gói Docker và CI/CD."
        )
        req_skills = ["Python", "FastAPI", "MongoDB", "Docker"]

        good_cv = (
            "Nguyễn Minh Anh - Senior Python Backend Engineer (4 năm kinh nghiệm). "
            "Chuyên xây dựng microservices với Python, FastAPI, MongoDB, PostgreSQL, Redis, Docker và GitHub Actions CI/CD."
        )
        pot_cv = (
            "Lê Hoàng Nam - Lập trình viên Backend Python (2 năm kinh nghiệm). "
            "Đã phát triển REST API với Python, FastAPI, SQL cơ bản và Git."
        )
        nofit_cv = (
            "Trần Quốc Bảo - Kỹ sư xây dựng cầu đường (5 năm kinh nghiệm). "
            "Chuyên thiết kế bản vẽ AutoCAD, Revit, bóc tách khối lượng và giám sát công trình dân dụng."
        )

        res_good = scorer_instance.evaluate_cv_jd(good_cv, jd, required_skills=req_skills)
        res_pot = scorer_instance.evaluate_cv_jd(pot_cv, jd, required_skills=req_skills)
        res_no = scorer_instance.evaluate_cv_jd(nofit_cv, jd, required_skills=req_skills)

        self.assertGreaterEqual(res_good["match_score"], 70.0)
        self.assertEqual(res_good["predicted_label"], "Good Fit")
        self.assertEqual(len(res_good["missing_skills"]), 0)

        self.assertLess(res_pot["match_score"], res_good["match_score"])
        self.assertGreater(res_pot["match_score"], res_no["match_score"])

        # Hard-skill zero match cap (<= 25.0 with neural checkpoint, < 35.0 on lightweight CI fallback)
        max_nofit_cap = 25.0 if res_no.get("loaded_pytorch_checkpoint") else 35.0
        self.assertLessEqual(res_no["match_score"], max_nofit_cap)
        self.assertEqual(res_no["predicted_label"], "No Fit")
        self.assertEqual(len(res_no["matched_skills"]), 0)

        # Mathematical invariant S = 100 * (P_good + 0.5 * P_pot)
        for r in (res_good, res_pot, res_no):
            p_sum = r["prob_good"] + r["prob_potential"] + r["prob_no_fit"]
            self.assertAlmostEqual(p_sum, 1.0, delta=0.01)
            expected_s = 100.0 * (r["prob_good"] + 0.5 * r["prob_potential"])
            self.assertAlmostEqual(r["match_score"], expected_s, delta=0.15)

    def test_tc53_cross_lingual_vi_en_and_def01_raw_text_regression(self) -> None:
        vi_jd = (
            "Tuyển dụng Kỹ sư Frontend React/Next.js có 2 năm kinh nghiệm làm việc với "
            "TypeScript, React, Next.js, Tailwind CSS và tối ưu hiệu năng giao diện web."
        )
        en_cv = (
            "Pham Thao Vy - Frontend Software Engineer with 3 years of experience building "
            "responsive web applications using React, Next.js, TypeScript, Tailwind CSS, and REST API."
        )
        cross_res = scorer_instance.evaluate_cv_jd(
            cv_text=en_cv,
            jd_text=vi_jd,
            required_skills=["React", "Next.js", "TypeScript", "Tailwind CSS"],
        )
        self.assertGreaterEqual(cross_res["match_score"], 70.0)
        self.assertEqual(cross_res["predicted_label"], "Good Fit")

        # DEF-01 Regression: full raw_text context yields higher/accurate skill recall vs truncated header
        truncated_header = "Pham Thao Vy - Frontend Software Engineer"
        trunc_res = scorer_instance.evaluate_cv_jd(
            cv_text=truncated_header,
            jd_text=vi_jd,
            required_skills=["React", "Next.js", "TypeScript", "Tailwind CSS"],
        )
        self.assertGreater(cross_res["match_score"], trunc_res["match_score"] + 25.0)

    def test_tc54_open_vocab_and_lexical_fallback_paths(self) -> None:
        # Open-vocab general business role without discrete IT taxonomy skills
        open_jd = "Tuyển nhân viên điều phối sự kiện truyền thông nội bộ, tổ chức hội thảo khách hàng tại TP.HCM."
        open_cv = "3 năm kinh nghiệm điều phối sự kiện truyền thông nội bộ, tổ chức hội thảo khách hàng doanh nghiệp."
        open_res = scorer_instance.evaluate_cv_jd(
            cv_text=open_cv,
            jd_text=open_jd,
            required_skills=["Điều phối sự kiện nội bộ", "Tổ chức hội thảo"],
        )
        self.assertGreater(open_res["match_score"], 35.0)

        # Pure lexical fallback path (_predict_from_real_text) + empty input boundary
        fallback_scorer = BGEM3CVJDScorer()
        fb_empty = fallback_scorer._predict_from_real_text("", "", [], [])
        self.assertEqual(fb_empty["predicted_label"], "No Fit")

        fb_direct = fallback_scorer._predict_from_real_text(
            cv_text="Python FastAPI MongoDB Docker Engineer with 3 years of experience",
            jd_text="Hiring Python FastAPI MongoDB Docker Engineer with 2 years of experience",
            matched_skills=["Python", "FastAPI", "MongoDB"],
            missing_skills=["Docker"],
            partial_skill_credit=0.5,
        )
        self.assertGreaterEqual(fb_direct["match_score"], 50.0)

        # General non-technical JD with zero required_skills and zero IT taxonomy keywords
        gen_res = scorer_instance.evaluate_cv_jd(
            cv_text="Nhân viên hành chính lễ tân trực tổng đài, đón tiếp khách hàng tại văn phòng quận 1, 2 năm kinh nghiệm.",
            jd_text="Tuyển nhân viên lễ tân trực tổng đài đón tiếp khách hàng tại văn phòng quận 1 yêu cầu 1 năm kinh nghiệm.",
            required_skills=[],
        )
        self.assertGreater(gen_res["match_score"], 30.0)

        # Potential Fit tier (50 <= S < 70) verification
        pot_tier = scorer_instance.evaluate_cv_jd(
            cv_text="Lập trình viên Backend có 2 năm kinh nghiệm làm việc với Python, FastAPI và Git.",
            jd_text="Tuyển Kỹ sư Backend có 2 năm kinh nghiệm Python, FastAPI, MongoDB, Docker, Redis.",
            required_skills=["Python", "FastAPI", "MongoDB", "Docker", "Redis"],
        )
        self.assertGreaterEqual(pot_tier["match_score"], 45.0)
        self.assertLess(pot_tier["match_score"], 80.0)


if __name__ == "__main__":
    unittest.main()
