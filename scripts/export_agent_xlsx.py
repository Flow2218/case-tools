#!/usr/bin/env python3
import json
from datetime import datetime, date
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "agent.xlsx"
OUTPUT = ROOT / "public" / "data" / "agent-data.json"

SKIP_SHEETS = {"中转状态统计"}


def serialize_cell(value):
    if value is None:
        return ""
    if isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d %H:%M:%S") if isinstance(value, datetime) else value.isoformat()
    return str(value)


def format_timestamp(timestamp):
    return datetime.fromtimestamp(timestamp).strftime("%Y-%m-%d %H:%M:%S")


def file_created_at(path):
    stat = path.stat()
    return format_timestamp(getattr(stat, "st_birthtime", stat.st_ctime))


def trim_headers(values):
    headers = [serialize_cell(value).strip() for value in values]
    while headers and headers[-1] == "":
        headers.pop()
    return headers


def trim_row(values, width):
    row = [serialize_cell(value) for value in values[:width]]
    if len(row) < width:
        row.extend([""] * (width - len(row)))
    return row


def column_name(index):
    name = ""
    while index:
        index, remainder = divmod(index - 1, 26)
        name = chr(65 + remainder) + name
    return name


def sheet_headers(worksheet):
    if worksheet.title == "统计":
        return [column_name(index) for index in range(1, worksheet.max_column + 1)]
    raw_headers = next(worksheet.iter_rows(min_row=1, max_row=1, values_only=True), [])
    headers = trim_headers(raw_headers)
    return headers or [column_name(index) for index in range(1, worksheet.max_column + 1)]


def main():
    if not INPUT.exists():
        raise SystemExit(f"Excel file not found: {INPUT}")

    workbook = openpyxl.load_workbook(INPUT, data_only=False)
    sheets = []

    for worksheet in workbook.worksheets:
        if worksheet.title in SKIP_SHEETS:
            continue

        headers = sheet_headers(worksheet)
        if not headers:
            continue

        width = len(headers)
        rows = []
        start_row = 1 if worksheet.title == "统计" else 2
        for row_index, values in enumerate(worksheet.iter_rows(min_row=start_row, values_only=True), start=start_row):
            row_values = trim_row(values, width)
            if not any(cell.strip() for cell in row_values):
                continue
            row_text = "\n".join(cell for cell in row_values if cell).lower()
            rows.append({
                "rowNumber": row_index,
                "values": row_values,
                "searchText": row_text
            })

        sheets.append({
            "name": worksheet.title,
            "headers": headers,
            "rows": rows,
            "rowCount": len(rows),
            "columnCount": width
        })

    payload = {
        "sourceFile": str(INPUT.name),
        "generatedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "sourceCreatedAt": file_created_at(INPUT),
        "sheets": sheets
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Exported {len(sheets)} detail sheets to {OUTPUT}")


if __name__ == "__main__":
    main()
