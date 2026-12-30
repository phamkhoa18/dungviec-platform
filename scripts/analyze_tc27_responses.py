#!/usr/bin/env python3
"""Analyze exported Google Sheets CSV from TC2.7 User Experiment Google Form.

Usage:
    python3 scripts/analyze_tc27_responses.py <path_to_google_sheet_export.csv> [--out-anon docs/05-process/evidence/14_User_Experiment_Responses_Anonymized.csv]

Computes:
- Anonymized participant table (U01..Un, stripping raw nicknames/timestamps if desired while preserving date & hour)
- Per-task & overall Task Success Rate (%)
- Mean / Median Time on Task (seconds)
- Mean / Total Error Count
- Exact System Usability Scale (SUS) score per user (0..100) and group average
- Before vs After (Vòng 1 vs Vòng 2) quantitative comparison for TC2.7 Level 5
"""
from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
from pathlib import Path


def parse_error_count(val: str) -> int:
    v = (val or "").strip()
    if not v:
        return 0
    if v.isdigit():
        return int(v)
    if "4" in v:
        return 4
    return 0


def task_passed(val: str) -> tuple[int, int]:
    """Return (completed_0_or_1, friction_0_or_1)."""
    v = (val or "").strip().lower()
    if not v or "không hoàn thành" in v:
        return (0, 0)
    if "lúng túng" in v:
        return (1, 1)
    return (1, 0)


def compute_sus(scores_1_to_5: list[int]) -> float:
    if len(scores_1_to_5) != 10:
        raise ValueError(f"Expected 10 SUS items, got {len(scores_1_to_5)}")
    odd_sum = sum(scores_1_to_5[i] - 1 for i in (0, 2, 4, 6, 8))
    even_sum = sum(5 - scores_1_to_5[i] for i in (1, 3, 5, 7, 9))
    return round((odd_sum + even_sum) * 2.5, 2)


def find_col(headers: list[str], prefix: str) -> int:
    for idx, h in enumerate(headers):
        if prefix.lower() in h.lower():
            return idx
    raise KeyError(f"Column containing '{prefix}' not found in headers: {headers}")


def find_cols(headers: list[str], prefix: str) -> list[int]:
    return [idx for idx, h in enumerate(headers) if prefix.lower() in h.lower()]


def summarize_records(records: list[dict]) -> dict:
    if not records:
        return {"count": 0}
    total_tasks = sum(r["tasks_total"] for r in records)
    passed_tasks = sum(r["tasks_passed"] for r in records)
    times = [r["time_sec"] for r in records]
    errs = [r["errors"] for r in records]
    sus_list = [r["sus"] for r in records]
    return {
        "count": len(records),
        "task_success_rate_pct": round(100.0 * passed_tasks / total_tasks, 2) if total_tasks else 0.0,
        "tasks_passed": f"{passed_tasks}/{total_tasks}",
        "mean_time_sec": round(statistics.mean(times), 1),
        "median_time_sec": round(statistics.median(times), 1),
        "mean_errors": round(statistics.mean(errs), 2),
        "total_errors": sum(errs),
        "mean_sus": round(statistics.mean(sus_list), 2),
        "min_sus": min(sus_list),
        "max_sus": max(sus_list),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv_path", type=Path, help="Exported Google Form CSV path")
    ap.add_argument("--out-anon", type=Path, default=None, help="Write anonymized CSV path")
    ap.add_argument("--out-json", type=Path, default=None, help="Write summary JSON path")
    args = ap.parse_args()

    with args.csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))

    if len(rows) < 2:
        print("CSV has no data rows yet.", file=sys.stderr)
        return 1

    headers = rows[0]
    ts_col = 0
    group_col = find_col(headers, "2. Bạn thuộc nhóm đối tượng")
    device_col = find_col(headers, "3. Thiết bị")
    round_col = find_col(headers, "4. Bạn đang tham gia đợt")
    role_col = find_col(headers, "5. Vai trò")

    uv_cols = [find_col(headers, f"UV-0{i}") for i in range(1, 5)]
    hr_cols = [find_col(headers, f"HR-0{i}") for i in range(1, 5)]
    time_cols = find_cols(headers, "Tổng thời gian")
    err_cols = find_cols(headers, "Số lần bạn gặp lỗi")
    sus_cols = [find_col(headers, f"SUS-{i:02d}") for i in range(1, 11)]
    fb1_col = find_col(headers, "Góp ý 1")
    fb2_col = find_col(headers, "Góp ý 2")

    records: list[dict] = []
    for idx, row in enumerate(rows[1:], start=1):
        if not any(c.strip() for c in row):
            continue
        uid = f"U{idx:02d}"
        role_raw = row[role_col].strip()
        is_hr = "nhà tuyển dụng" in role_raw.lower() or "hr" in role_raw.lower()
        t_cols = hr_cols if is_hr else uv_cols

        task_outcomes = [row[c].strip() for c in t_cols]
        parsed_tasks = [task_passed(v) for v in task_outcomes]
        passed_cnt = sum(x[0] for x in parsed_tasks)
        friction_cnt = sum(x[1] for x in parsed_tasks)

        time_val_str = row[time_cols[1]].strip() if is_hr else row[time_cols[0]].strip()
        time_sec = float(time_val_str) if time_val_str else 0.0

        err_val_str = row[err_cols[1]].strip() if is_hr else row[err_cols[0]].strip()
        errors = parse_error_count(err_val_str)

        sus_vals = [int(row[c].strip()) for c in sus_cols]
        sus_score = compute_sus(sus_vals)

        round_raw = row[round_col].strip()
        round_key = "round_2" if "vòng 2" in round_raw.lower() else "round_1"

        records.append(
            {
                "uid": uid,
                "timestamp": row[ts_col].strip(),
                "target_group": row[group_col].strip(),
                "device": row[device_col].strip(),
                "round": "Vòng 2 (Sau cải tiến)" if round_key == "round_2" else "Vòng 1 (Trước cải tiến)",
                "round_key": round_key,
                "role": "Nhà tuyển dụng (HR)" if is_hr else "Ứng viên",
                "tasks_passed": passed_cnt,
                "tasks_total": 4,
                "task_friction_count": friction_cnt,
                "task_details": task_outcomes,
                "time_sec": time_sec,
                "errors": errors,
                "sus_items": sus_vals,
                "sus": sus_score,
                "pain_point": row[fb1_col].strip(),
                "suggestion": row[fb2_col].strip(),
            }
        )

    summary = {
        "overall": summarize_records(records),
        "round_1_before": summarize_records([r for r in records if r["round_key"] == "round_1"]),
        "round_2_after": summarize_records([r for r in records if r["round_key"] == "round_2"]),
        "candidate_role": summarize_records([r for r in records if r["role"] == "Ứng viên"]),
        "hr_role": summarize_records([r for r in records if r["role"] == "Nhà tuyển dụng (HR)"]),
        "participants": records,
    }

    if args.out_anon:
        args.out_anon.parent.mkdir(parents=True, exist_ok=True)
        with args.out_anon.open("w", encoding="utf-8", newline="") as out_f:
            writer = csv.writer(out_f)
            writer.writerow(
                [
                    "Mã ẩn danh",
                    "Thời điểm ghi nhận",
                    "Đợt thử nghiệm",
                    "Vai trò kịch bản",
                    "Nhóm đối tượng",
                    "Thiết bị",
                    "Số tác vụ hoàn thành",
                    "Thời gian (giây)",
                    "Số lỗi/vướng mắc",
                    "Điểm SUS (0-100)",
                    "Vướng mắc thực tế ghi nhận",
                    "Đề xuất cải tiến",
                ]
            )
            for r in records:
                writer.writerow(
                    [
                        r["uid"],
                        r["timestamp"],
                        r["round"],
                        r["role"],
                        r["target_group"],
                        r["device"],
                        f"{r['tasks_passed']}/{r['tasks_total']}",
                        int(r["time_sec"]),
                        r["errors"],
                        r["sus"],
                        r["pain_point"],
                        r["suggestion"],
                    ]
                )

    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    print(json.dumps({k: v for k, v in summary.items() if k != "participants"}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
