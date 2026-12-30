"""Bộ kiểm thử tự động cho Python AI Microservice (CV Parser & BAAI/bge-m3 Fit Scorer)."""
from __future__ import annotations

import base64
import sys
import unittest
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = AI_DIR.parent
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from main import (
    handle_evaluate_fit_batch_payload,
    handle_evaluate_fit_payload,
    handle_health,
    handle_model_info,
    handle_parse_cv_payload,
)
from services.cv_parser import validate_cv_file


class TestAIServiceCore(unittest.TestCase):
    def test_health_and_model_info(self) -> None:
        health = handle_health()
        self.assertEqual(health["status"], "ok")
        self.assertIn("model", health)
        self.assertIn("checkpoint_directory", health["model"])

        info = handle_model_info()
        self.assertEqual(info["status"], "ok")
        self.assertIn("experiment", info)

    def test_validate_cv_file_enforces_qt01(self) -> None:
        with self.assertRaises(ValueError):
            validate_cv_file("malware.exe", b"MZ-invalid")

        with self.assertRaises(ValueError):
            validate_cv_file("empty.pdf", b"")

        oversized = b"x" * (5 * 1024 * 1024 + 10)
        with self.assertRaises(ValueError):
            validate_cv_file("too_large.pdf", oversized)

    def test_parse_cv_raw_text_and_seed_pdf(self) -> None:
        raw_res = handle_parse_cv_payload(
            {
                "file_name": "backend_cv.pdf",
                "raw_text": (
                    "Kỹ sư Backend có 3 năm kinh nghiệm phát triển REST API với "
                    "Python, FastAPI, MongoDB, Docker và GitHub Actions CI/CD."
                ),
            }
        )
        self.assertEqual(raw_res["status"], "ok")
        lowered = [s.lower() for s in raw_res["extracted_skills"]]
        self.assertTrue(any("python" in s for s in lowered))
        self.assertTrue(any("docker" in s for s in lowered))

        seed_pdf = REPO_ROOT / "web" / "storage" / "cvs" / "Nguyen_Minh_Anh_Python_Backend_CV.pdf"
        if seed_pdf.exists():
            b64_data = base64.b64encode(seed_pdf.read_bytes()).decode("ascii")
            pdf_res = handle_parse_cv_payload(
                {
                    "file_name": seed_pdf.name,
                    "file_base64": b64_data,
                }
            )
            self.assertEqual(pdf_res["status"], "ok")
            self.assertEqual(pdf_res["file_type"], "pdf")
            self.assertGreater(len(pdf_res["raw_text"]), 40)

    def test_evaluate_fit_and_batch_scoring_qt04(self) -> None:
        jd_backend = (
            "Tuyển dụng Kỹ sư Backend Python có tối thiểu 2 năm kinh nghiệm làm việc "
            "với FastAPI, MongoDB, Docker, xây dựng REST API và CI/CD."
        )
        matched_cv = (
            "Nguyễn Minh Anh - Python Backend Developer (3 năm kinh nghiệm). "
            "Thành thạo Python, FastAPI, MongoDB, PostgreSQL, Docker, REST API, Git, CI/CD."
        )
        unmatched_cv = (
            "Trần Quốc Bảo - Kỹ sư xây dựng dân dụng. "
            "Chuyên bóc tách khối lượng công trình, AutoCAD, Revit và giám sát thi công."
        )

        good_res = handle_evaluate_fit_payload(
            {
                "cv_text": matched_cv,
                "jd_text": jd_backend,
                "required_skills": ["Python", "FastAPI", "MongoDB", "Docker"],
            }
        )
        low_res = handle_evaluate_fit_payload(
            {
                "cv_text": unmatched_cv,
                "jd_text": jd_backend,
                "required_skills": ["Python", "FastAPI", "MongoDB", "Docker"],
            }
        )

        ev_good = good_res["evaluation"]
        ev_low = low_res["evaluation"]
        self.assertGreater(ev_good["match_score"], ev_low["match_score"])
        self.assertGreaterEqual(ev_good["match_score"], 70.0)
        self.assertEqual(ev_good["predicted_label"], "Good Fit")
        self.assertLess(ev_low["match_score"], 50.0)
        self.assertEqual(ev_low["predicted_label"], "No Fit")

        batch_res = handle_evaluate_fit_batch_payload(
            {
                "jd_text": jd_backend,
                "required_skills": ["Python", "FastAPI"],
                "items": [
                    {"id": "cv-1", "cv_text": matched_cv},
                    {"id": "cv-2", "cv_text": unmatched_cv},
                ],
            }
        )
        self.assertEqual(batch_res["status"], "ok")
        self.assertEqual(len(batch_res["results"]), 2)

        with self.assertRaises(ValueError):
            handle_evaluate_fit_batch_payload({"jd_text": jd_backend, "items": []})


if __name__ == "__main__":
    unittest.main()
