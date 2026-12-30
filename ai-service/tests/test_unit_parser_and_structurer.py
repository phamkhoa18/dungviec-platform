"""Tầng 1 (Unit Test): Kiểm thử bộ đọc CV 1-2 cột, DOCX, quy tắc QT-01, chống XXE (DEF-08) và CV Structurer."""
from __future__ import annotations

import io
import sys
import unittest
import zipfile
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = AI_DIR.parent
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from services.cv_parser import parse_cv_file, validate_cv_file
from services.cv_structurer import (
    fold,
    get_locations,
    get_taxonomy,
    is_upper_text,
    smart_title,
    strip_bullet,
    structure_cv,
)
from services.entity_extractor import (
    canonicalize_skill,
    extract_skills_from_text,
    extract_years_of_experience,
    get_skill_aliases,
)
from services.layout_engine import (
    Line,
    extract_docx_lines,
    lines_from_plain_text,
    lines_to_text,
    normalize_text,
    order_page_lines,
)


def _build_valid_docx_bytes() -> bytes:
    import docx  # type: ignore

    doc = docx.Document()
    hdr = doc.sections[0].header.paragraphs[0]
    hdr.text = "NGUYỄN MINH ANH - PYTHON BACKEND ENGINEER"
    doc.add_heading("MỤC TIÊU NGHỀ NGHIỆP", level=1)
    doc.add_paragraph(
        "Kỹ sư phần mềm có 3 năm kinh nghiệm phát triển hệ thống microservices với Python, FastAPI và MongoDB."
    )
    tbl = doc.add_table(rows=2, cols=2)
    tbl.cell(0, 0).text = "Học vấn"
    tbl.cell(0, 1).text = "Đại học Sư phạm Kỹ thuật TP.HCM (2020 - 2024) - GPA: 3.5/4.0"
    tbl.cell(1, 0).text = "Kỹ năng chuyên môn"
    tbl.cell(1, 1).text = "Python, FastAPI, Docker, MongoDB, PostgreSQL, Git"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _build_xxe_docx_bytes() -> bytes:
    buf = io.BytesIO()
    malicious_xml = (
        b'<?xml version="1.0" encoding="UTF-8"?>'
        b'<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
        b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        b"<w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body></w:document>"
    )
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", malicious_xml)
    return buf.getvalue()


class TestUnitParserAndStructurer(unittest.TestCase):
    def test_tc31_qt01_file_validation_and_negative_cases(self) -> None:
        self.assertEqual(validate_cv_file("resume.PDF", b"%PDF-1.4 content"), ".pdf")
        self.assertEqual(validate_cv_file("resume.docx", b"PK\x03\x04 content"), ".docx")

        with self.assertRaisesRegex(ValueError, "QT-01"):
            validate_cv_file("script.exe", b"MZ-executable")

        with self.assertRaisesRegex(ValueError, "QT-01"):
            validate_cv_file("empty.pdf", b"")

        with self.assertRaisesRegex(ValueError, "QT-01"):
            validate_cv_file("huge.pdf", b"a" * (5 * 1024 * 1024 + 1))

    def test_tc43_tc44_layout_single_vs_two_column_ordering(self) -> None:
        cleaned = normalize_text("Kỹ\u00a0năng:  \ufb01nance (cid:14) \ue001 Python\u200b")
        self.assertIn("finance", cleaned)
        self.assertNotIn("(cid:14)", cleaned)

        # Single-column CV with right-aligned dates must NOT be split into 2 columns
        single_lines = [
            Line("NGUYỄN MINH ANH", 40, 20, 280, 38, size=16, bold=True),
            Line("KINH NGHIỆM LÀM VIỆC", 40, 60, 240, 74, size=13, bold=True),
            Line("Công ty TNHH Phần mềm Vincode", 40, 90, 260, 102),
            Line("01/2023 - Hiện tại", 420, 90, 540, 102),
            Line("Phát triển dịch vụ FastAPI và MongoDB", 40, 112, 340, 124),
            Line("Công ty Cổ phần Công nghệ Số", 40, 140, 250, 152),
            Line("06/2021 - 12/2022", 420, 140, 540, 152),
            Line("Xây dựng REST API và kiểm thử tự động", 40, 162, 330, 174),
            Line("HỌC VẤN", 40, 195, 140, 209, size=13, bold=True),
            Line("Đại học Sư phạm Kỹ thuật TP.HCM", 40, 220, 290, 232),
            Line("2019 - 2023", 440, 220, 540, 232),
        ]
        ordered_single, is_two_col = order_page_lines(single_lines, page_width=595.0)
        self.assertFalse(is_two_col)
        joined_single = lines_to_text(ordered_single)
        self.assertIn("Vincode", joined_single)
        self.assertIn("01/2023 - Hiện tại", joined_single)

        # True 2-column CV with top banner + left sidebar + right main column
        two_col_lines = [
            Line("PHẠM ĐĂNG KHOA - FULLSTACK & AI ENGINEER", 40, 20, 540, 42, size=16, bold=True),
            Line("LIÊN HỆ", 35, 70, 150, 84, bold=True),
            Line("Email: khoa.dev@hcmute.edu.vn", 35, 92, 195, 104),
            Line("SĐT: 0901234567", 35, 112, 185, 124),
            Line("KỸ NĂNG", 35, 140, 150, 154, bold=True),
            Line("Python, FastAPI, Docker", 35, 162, 195, 174),
            Line("React, TypeScript, Next.js", 35, 182, 195, 194),
            Line("KINH NGHIỆM LÀM VIỆC", 250, 70, 460, 84, bold=True),
            Line("Kỹ sư Backend AI tại Công ty ABC", 250, 92, 530, 104),
            Line("Thiết kế pipeline bóc tách CV song ngữ", 250, 112, 535, 124),
            Line("Tối ưu truy vấn MongoDB và chỉ mục", 250, 132, 520, 144),
            Line("DỰ ÁN TIÊU BIỂU", 250, 162, 430, 176, bold=True),
            Line("Nền tảng tuyển dụng Đúng Việc", 250, 182, 520, 194),
        ]
        ordered_two, detected_two = order_page_lines(two_col_lines, page_width=595.0)
        self.assertTrue(detected_two)
        texts = [ln.text for ln in ordered_two]
        self.assertLess(texts.index("KỸ NĂNG"), texts.index("KINH NGHIỆM LÀM VIỆC"))
        self.assertIn("bbox", ordered_two[0].to_dict())

    def test_tc46_tc47_docx_parsing_and_def08_xxe_regression(self) -> None:
        docx_bytes = _build_valid_docx_bytes()
        parsed = parse_cv_file("Nguyen_Minh_Anh.docx", docx_bytes)
        self.assertEqual(parsed["file_type"], "docx")
        self.assertTrue(parsed["two_column_detected"])
        self.assertIn("FastAPI", parsed["raw_text"])

        # Regression DEF-08: block XML external entity (<!DOCTYPE / <!ENTITY)
        xxe_bytes = _build_xxe_docx_bytes()
        with self.assertRaisesRegex(ValueError, "QT-01"):
            extract_docx_lines(xxe_bytes)

        # Corrupted DOCX bytes
        with self.assertRaisesRegex(ValueError, "QT-01"):
            extract_docx_lines(b"not-a-valid-zip-or-docx")

    def test_tc48_tc49_entity_extractor_and_full_cv_structurer(self) -> None:
        self.assertEqual(fold("Đúng Việc Kỹ Sư"), "dung viec ky su")
        self.assertTrue(is_upper_text("DAI HOC SU PHAM KY THUAT"))
        self.assertIn("HCMUTE", smart_title("TRUONG DAI HOC HCMUTE"))
        self.assertEqual(strip_bullet("• Phát triển REST API"), "Phát triển REST API")
        self.assertGreater(len(get_locations()), 30)
        self.assertGreater(len(get_taxonomy().entries), 150)

        self.assertEqual(canonicalize_skill("reactjs"), "ReactJS")
        self.assertTrue(len(get_skill_aliases("Python")) >= 1)
        self.assertEqual(extract_skills_from_text(""), [])
        sk = extract_skills_from_text("Thành thạo Python, FastAPI, MongoDB, Docker; js, ts, go", include_soft=True)
        self.assertIn("Python", sk)
        self.assertIn("Docker", sk)

        self.assertEqual(extract_years_of_experience(""), 0.0)
        self.assertEqual(extract_years_of_experience("Ứng viên có 3,5 năm kinh nghiệm Backend"), 3.5)
        self.assertEqual(extract_years_of_experience("Senior Engineer with 4 years of experience"), 4.0)
        self.assertGreaterEqual(extract_years_of_experience("Làm việc từ 01/2021 - 01/2024 tại FPT"), 2.9)

        sample_cv_text = """
        PHẠM ĐĂNG KHOA
        Backend & AI Engineer
        Email: phamkhoa.dev@gmail.com | SĐT: 0912 345 678
        Địa chỉ: Thủ Đức, TP. Hồ Chí Minh
        GitHub: https://github.com/phamkhoa18

        MỤC TIÊU NGHỀ NGHIỆP
        Kỹ sư phần mềm định hướng phát triển hệ thống web và trí tuệ nhân tạo xử lý ngôn ngữ tự nhiên trong tuyển dụng.

        KINH NGHIỆM LÀM VIỆC
        Công ty TNHH Công nghệ Vincode | 01/2023 - 12/2024
        Backend Python Developer
        - Thiết kế kiến trúc FastAPI, MongoDB và Docker cho hệ thống phân tích hồ sơ.
        - Triển khai pipeline GitHub Actions CI/CD tự động hóa kiểm thử và đóng gói.

        Công ty Cổ phần Giải pháp Số | 03/2022 - 03/2023
        Junior Web Developer
        - Phát triển giao diện React, TypeScript và Next.js kết nối REST API.

        HỌC VẤN
        Trường Đại học Sư phạm Kỹ thuật TP.HCM (HCMUTE) | 2020 - 2024
        Chuyên ngành: Công nghệ Phần mềm - Đại học (Kỹ sư)
        GPA: 3.48/4.0

        KỸ NĂNG CHUYÊN MÔN
        Python, FastAPI, TypeScript, React, Next.js, MongoDB, PostgreSQL, Docker, Git

        DỰ ÁN
        Hệ thống tuyển dụng Đúng Việc (2024)
        - Xây dựng bộ đọc CV PDF hai cột và mô hình chấm điểm song ngữ BAAI/bge-m3.

        CHỨNG CHỈ
        TOEIC 820 (2024)
        AWS Certified Cloud Practitioner (2023)

        NGOẠI NGỮ
        Tiếng Anh: Thành thạo
        """
        plain_lines = lines_from_plain_text(sample_cv_text)
        structured = structure_cv(plain_lines, file_name="Pham_Dang_Khoa_CV.pdf")
        self.assertEqual(structured["personal"]["email"], "phamkhoa.dev@gmail.com")
        self.assertIsNotNone(structured["personal"]["phone"])
        self.assertGreaterEqual(len(structured["experiences"]), 1)
        self.assertGreaterEqual(len(structured["educations"]), 1)
        self.assertGreaterEqual(len(structured["skills"]), 5)
        self.assertGreaterEqual(structured["total_experience_months"], 20)
        self.assertGreaterEqual(len(structured["certifications"]), 1)
        self.assertGreaterEqual(len(structured["languages"]), 1)

        # English CV with inline labels, multiple phones, and ongoing education
        en_cv_text = """
        JOHN NGUYEN
        Senior Data & Backend Developer
        Email: john.nguyen@example.com
        Phone: +84 909 111 222 / 0988 777 666
        Date of Birth: 15/08/1999 | Gender: Male
        LinkedIn: https://linkedin.com/in/johnnguyen

        PROFESSIONAL SUMMARY
        Experienced engineer building scalable Python data pipelines and RESTful microservices on cloud infrastructure.

        WORK EXPERIENCE
        Data Platform Engineer - TechCorp Vietnam (06/2021 - Present)
        • Built ETL workflows with Python, SQL, PostgreSQL, and Docker for analytics dashboards
        • Collaborated with product teams using Agile Scrum and Git

        Backend Intern - StartupLab (01/2020 - 05/2021)
        • Developed API endpoints with FastAPI and MongoDB

        EDUCATION
        Master of Computer Science - Ho Chi Minh City University of Technology (2024 - Present)
        Bachelor of Software Engineering - HCMUTE (2017 - 2021) | GPA: 8.4/10

        TECHNICAL SKILLS
        Programming: Python, TypeScript, SQL
        Frameworks & Tools: FastAPI, Docker, MongoDB, PostgreSQL, Git

        SOFT SKILLS
        Teamwork, Problem Solving, Communication

        PROJECTS
        Smart CV Matcher (2023): Implemented bilingual semantic matching service with FastAPI and PyTorch.

        CERTIFICATIONS & AWARDS
        IELTS 7.5 - British Council (2023)
        First Prize Student Research Award (2021)

        LANGUAGES
        English: Fluent | Japanese: Intermediate (JLPT N3)
        """
        en_structured = structure_cv(lines_from_plain_text(en_cv_text), file_name="John_Nguyen_CV.pdf")
        self.assertEqual(en_structured["personal"]["email"], "john.nguyen@example.com")
        self.assertGreaterEqual(len(en_structured["experiences"]), 1)
        self.assertGreaterEqual(len(en_structured["educations"]), 1)
        self.assertGreaterEqual(len(en_structured["projects"]), 1)

        # Fallback XML textbox branch in DOCX (< 150 chars in normal body, rich text inside textbox XML)
        tb_buf = io.BytesIO()
        tb_xml = (
            b'<?xml version="1.0" encoding="UTF-8"?>'
            b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            b"<w:body><w:p><w:r><w:b/><w:t>LE HOANG NAM - DATA ANALYST</w:t></w:r></w:p>"
            b"<w:p><w:r><w:t>Email: nam.da@gmail.com | Phone: 0933444555 | Python, SQL, Power BI, Excel, Tableau</w:t></w:r></w:p>"
            b"</w:body></w:document>"
        )
        with zipfile.ZipFile(tb_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("word/document.xml", tb_xml)
        tb_lines, _tb_meta = extract_docx_lines(tb_buf.getvalue())
        self.assertGreaterEqual(len(tb_lines), 2)

        # Synthetic scanned PDF page (image-only page triggers OCR pipeline cleanly)
        try:
            import fitz  # type: ignore

            scan_doc = fitz.open()
            pg = scan_doc.new_page(width=400, height=200)
            pix_doc = fitz.open()
            p2 = pix_doc.new_page(width=400, height=200)
            p2.insert_text((30, 60), "PHAM THAO VY - FRONTEND REACT DEVELOPER", fontsize=13)
            p2.insert_text((30, 95), "Skills: ReactJS, TypeScript, Next.js, Tailwind CSS", fontsize=11)
            png_data = p2.get_pixmap(dpi=150).tobytes("png")
            pix_doc.close()
            pg.insert_image(fitz.Rect(0, 0, 400, 200), stream=png_data)
            scan_bytes = scan_doc.tobytes()
            scan_doc.close()
            scan_parsed = parse_cv_file("Scanned_CV.pdf", scan_bytes)
            self.assertEqual(scan_parsed["file_type"], "pdf")
        except ImportError:
            pass

        # Real PDF seed files verification
        for pdf_name in (
            "Nguyen_Minh_Anh_Python_Backend_CV.pdf",
            "Pham_Thao_Vy_ReactJS_Frontend_CV.pdf",
        ):
            pdf_path = REPO_ROOT / "web" / "storage" / "cvs" / pdf_name
            if pdf_path.exists():
                res = parse_cv_file(pdf_name, pdf_path.read_bytes())
                self.assertEqual(res["file_type"], "pdf")
                self.assertGreater(len(res["raw_text"]), 50)


if __name__ == "__main__":
    unittest.main()
