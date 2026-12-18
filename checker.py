#!/usr/bin/env python3
"""Attendance checker.

Reads attendance.csv and writes result.csv with percentage + status.
"""

from __future__ import annotations

import argparse
import csv
from decimal import Decimal, InvalidOperation
from pathlib import Path

REQUIRED_FIELDS = ("name", "attended", "total")
OUTPUT_FIELDS = ("name", "attended", "total", "percentage", "status")


def parse_number(raw: str) -> Decimal | None:
    value = (raw or "").strip()
    if value == "":
        return None
    try:
        return Decimal(value)
    except InvalidOperation:
        return None


def format_percentage(value: Decimal) -> str:
    # Up to 2 decimals, trim trailing zeros.
    text = format(value.quantize(Decimal("0.01")), "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text or "0"


def evaluate_row(row: dict[str, str]) -> dict[str, str]:
    name = (row.get("name") or "").strip()
    attended_raw = (row.get("attended") or "").strip()
    total_raw = (row.get("total") or "").strip()

    attended = parse_number(attended_raw)
    total = parse_number(total_raw)

    percentage = "N/A"
    status = "Invalid"

    valid_numbers = (
        attended is not None
        and total is not None
        and attended == attended.to_integral_value()
        and total == total.to_integral_value()
    )

    if valid_numbers:
        attended_int = int(attended)
        total_int = int(total)
        if total_int > 0 and attended_int >= 0 and attended_int <= total_int:
            pct = (Decimal(attended_int) / Decimal(total_int)) * Decimal(100)
            percentage = format_percentage(pct)
            if pct >= 75:
                status = "OK"
            elif pct >= 65:
                status = "Warning"
            else:
                status = "Detained"

    return {
        "name": name,
        "attended": attended_raw,
        "total": total_raw,
        "percentage": percentage,
        "status": status,
    }


def read_rows(input_path: Path) -> list[dict[str, str]]:
    with input_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        fieldnames = reader.fieldnames or []
        missing = [field for field in REQUIRED_FIELDS if field not in fieldnames]
        if missing:
            raise ValueError(
                f"Missing required column(s): {', '.join(missing)}. "
                f"Expected: {', '.join(REQUIRED_FIELDS)}"
            )

        rows: list[dict[str, str]] = []
        for row in reader:
            # Skip fully empty lines.
            if not row or all((value or "").strip() == "" for value in row.values()):
                continue
            rows.append(evaluate_row(row))
        return rows


def write_rows(output_path: Path, rows: list[dict[str, str]]) -> None:
    with output_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(OUTPUT_FIELDS))
        writer.writeheader()
        writer.writerows(rows)


def print_summary(rows: list[dict[str, str]]) -> None:
    counts = {"OK": 0, "Warning": 0, "Detained": 0, "Invalid": 0}
    for row in rows:
        counts[row["status"]] = counts.get(row["status"], 0) + 1
    print(f"Processed {len(rows)} row(s)")
    for status in ("OK", "Warning", "Detained", "Invalid"):
        print(f"{status}: {counts.get(status, 0)}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate attendance result.csv")
    parser.add_argument("--input", default="attendance.csv", help="Input CSV path")
    parser.add_argument("--output", default="result.csv", help="Output CSV path")
    args = parser.parse_args()

    input_path = Path(args.input)
    output_path = Path(args.output)

    if not input_path.exists():
        raise SystemExit(f"Input file not found: {input_path}")

    rows = read_rows(input_path)
    write_rows(output_path, rows)
    print_summary(rows)
    print(f"Wrote {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
