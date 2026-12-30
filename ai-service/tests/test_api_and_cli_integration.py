"""Tầng 2 & 3 (Integration & API Test): Kiểm thử HTTP Server, FastAPI endpoints và cầu nối CLI stdin/stdout."""
from __future__ import annotations

import base64
import json
import subprocess
import sys
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = AI_DIR.parent
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

import main as ai_main


class TestAIServiceAPIAndCLI(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), ai_main.AIServiceHTTPHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def _http_json(self, method: str, path: str, body: bytes | None = None) -> tuple[int, dict]:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=body,
            method=method,
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                return resp.getcode(), json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_http_endpoints_positive_negative_and_boundary(self) -> None:
        code, health = self._http_json("GET", "/api/v1/health")
        self.assertEqual(code, 200)
        self.assertEqual(health["status"], "ok")

        code, info = self._http_json("GET", "/api/v1/model-info")
        self.assertEqual(code, 200)
        self.assertEqual(info["experiment"]["model_name"], "BAAI/bge-m3")

        code, opt = self._http_json("OPTIONS", "/api/v1/parse-cv")
        self.assertEqual(code, 200)
        self.assertEqual(opt["status"], "ok")

        code, not_found = self._http_json("GET", "/api/v1/nonexistent")
        self.assertEqual(code, 404)
        self.assertEqual(not_found["status"], "error")

        # Malformed JSON -> 400
        code, bad_json = self._http_json("POST", "/api/v1/parse-cv", b"{invalid-json")
        self.assertEqual(code, 400)
        self.assertEqual(bad_json["status"], "error")

        # Missing CV payload -> 400
        code, _missing_cv = self._http_json("POST", "/api/v1/parse-cv", json.dumps({"file_name": "a.pdf"}).encode())
        self.assertEqual(code, 400)

        # Invalid base64 -> 400
        code, _bad_b64 = self._http_json(
            "POST",
            "/api/v1/parse-cv",
            json.dumps({"file_name": "a.pdf", "file_base64": "%%%not_base64%%%"}).encode(),
        )
        self.assertEqual(code, 400)

        # Valid seed PDF via HTTP POST
        seed_pdf = REPO_ROOT / "web" / "storage" / "cvs" / "Nguyen_Minh_Anh_Python_Backend_CV.pdf"
        b64 = base64.b64encode(seed_pdf.read_bytes()).decode("ascii")
        code, parsed = self._http_json(
            "POST",
            "/api/v1/parse-cv",
            json.dumps({"file_name": seed_pdf.name, "file_base64": b64}).encode(),
        )
        self.assertEqual(code, 200)
        self.assertEqual(parsed["status"], "ok")
        self.assertIn("Python", parsed["extracted_skills"])

        # Evaluate-fit single & batch boundaries (empty = 400, > 50 items = 400)
        code, fit = self._http_json(
            "POST",
            "/api/v1/evaluate-fit",
            json.dumps({
                "cv_text": parsed["raw_text"],
                "jd_text": "Tuyển Python Backend FastAPI Docker 2 năm kinh nghiệm",
                "required_skills": "Python, FastAPI, Docker",
            }).encode(),
        )
        self.assertEqual(code, 200)
        self.assertGreaterEqual(fit["evaluation"]["match_score"], 60.0)

        code, batch_ok = self._http_json(
            "POST",
            "/api/v1/evaluate-fit-batch",
            json.dumps({
                "jd_text": "Tuyển Python FastAPI",
                "required_skills": "Python, FastAPI",
                "items": [{"id": 1, "cv_text": "Python FastAPI Developer 3 years"}],
            }).encode(),
        )
        self.assertEqual(code, 200)
        self.assertEqual(len(batch_ok["results"]), 1)

        code, _ = self._http_json(
            "POST",
            "/api/v1/evaluate-fit-batch",
            json.dumps({"jd_text": "JD", "items": []}).encode(),
        )
        self.assertEqual(code, 400)

        too_many = [{"id": i, "cv_text": "CV"} for i in range(51)]
        code, _ = self._http_json(
            "POST",
            "/api/v1/evaluate-fit-batch",
            json.dumps({"jd_text": "JD", "items": too_many}).encode(),
        )
        self.assertEqual(code, 400)

        code, _ = self._http_json("POST", "/api/v1/unknown", b"{}")
        self.assertEqual(code, 404)

    def test_cli_bridge_actions_and_fallback_contract(self) -> None:
        cli_path = str(AI_DIR / "cli.py")

        # Empty stdin returns health
        p_empty = subprocess.run([sys.executable, cli_path], input="", text=True, capture_output=True, check=False)
        self.assertEqual(p_empty.returncode, 0)
        self.assertEqual(json.loads(p_empty.stdout)["status"], "ok")

        # parse-cv + evaluate-fit via CLI JSON protocol
        req_eval = json.dumps({
            "action": "evaluate-fit",
            "payload": {
                "cv_text": "Python FastAPI MongoDB Docker 3 năm kinh nghiệm",
                "jd_text": "Tuyển kỹ sư Python FastAPI MongoDB Docker",
                "required_skills": ["Python", "FastAPI", "MongoDB", "Docker"],
            },
        })
        p_eval = subprocess.run([sys.executable, cli_path], input=req_eval, text=True, capture_output=True, check=False)
        self.assertEqual(p_eval.returncode, 0)
        out_eval = json.loads(p_eval.stdout)
        self.assertEqual(out_eval["status"], "ok")
        self.assertEqual(out_eval["evaluation"]["predicted_label"], "Good Fit")

        # Unknown action returns status=error cleanly
        p_unk = subprocess.run(
            [sys.executable, cli_path],
            input=json.dumps({"action": "unknown-cmd"}),
            text=True,
            capture_output=True,
            check=False,
        )
        self.assertEqual(json.loads(p_unk.stdout)["status"], "error")

        # Invalid JSON exits 1
        p_bad = subprocess.run([sys.executable, cli_path], input="{broken", text=True, capture_output=True, check=False)
        self.assertEqual(p_bad.returncode, 1)

        # In-process coverage of cli.main() and FastAPI route functions + raw_text branch
        import io as _io
        from unittest import mock

        import cli as ai_cli

        raw_parsed = ai_main.handle_parse_cv_payload({
            "file_name": "inline.pdf",
            "raw_text": "Kỹ sư Python FastAPI MongoDB Docker có 3 năm kinh nghiệm phát triển API.",
        })
        self.assertEqual(raw_parsed["extraction_method"], "raw_text_input")

        for cli_payload in (
            "",
            json.dumps({"action": "health"}),
            json.dumps({"action": "model-info"}),
            json.dumps({"action": "parse-cv", "payload": {"file_name": "a.pdf", "raw_text": "Python FastAPI Developer 3 years"}}),
            json.dumps({"action": "evaluate-fit", "payload": {"cv_text": "Python", "jd_text": "Python"}}),
            json.dumps({"action": "evaluate-fit-batch", "payload": {"jd_text": "Python", "items": [{"id": 1, "cv_text": "Python"}]}}),
            json.dumps({"action": "invalid"}),
        ):
            out_buf = _io.StringIO()
            with mock.patch.object(sys, "stdin", _io.StringIO(cli_payload)), mock.patch.object(sys, "stdout", out_buf):
                ai_cli.main()
            self.assertTrue(len(out_buf.getvalue()) > 2)

        if getattr(ai_main, "HAS_FASTAPI", False):
            self.assertEqual(ai_main.api_health()["status"], "ok")
            self.assertEqual(ai_main.api_model_info()["status"], "ok")
            self.assertEqual(
                ai_main.api_parse_cv(ai_main.ParseCVRequest(file_name="t.pdf", raw_text="Python FastAPI Developer"))["status"],
                "ok",
            )
            self.assertEqual(
                ai_main.api_evaluate_fit(ai_main.EvaluateFitRequest(cv_text="Python", jd_text="Python"))["status"],
                "ok",
            )
            self.assertEqual(
                ai_main.api_evaluate_fit_batch(
                    ai_main.EvaluateFitBatchRequest(
                        jd_text="Python",
                        items=[ai_main.EvaluateFitBatchItem(id=1, cv_text="Python")],
                    )
                )["status"],
                "ok",
            )


if __name__ == "__main__":
    unittest.main()
