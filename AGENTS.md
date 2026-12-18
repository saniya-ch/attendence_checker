# AGENTS.md

## Scope
- Small attendance checker: `attendance.csv` -> `result.csv`, with an optional interactive Ink TUI in `tui/`.
- Keep changes minimal and consistent with existing files.

## Working rules
- Do not guess missing SOP requirements; confirm assumptions before expanding scope.
- Prefer simple, readable scripts and Node/Python stdlib over extra tooling.
- Preserve CSV column names and input row order.

## Attendance rules (defaults)
- Input: `attendance.csv` with columns `name,attended,total`.
- Output: `result.csv` with columns `name,attended,total,percentage,status`.
- Percentage = `(attended / total) * 100` (per row).
- Status:
  - `OK` when percentage >= 75
  - `Warning` when 65 <= percentage < 75
  - `Detained` when percentage < 65
- Percentage formatting: up to 2 decimals, trim trailing zeros (e.g. `75`, `72.5`, `72.92`).
- Edge cases: if `total == 0`, missing/non-numeric/negative values, or `attended > total`, set `percentage = N/A` and `status = Invalid` (do not crash).

## TUI (optional)
- React + Ink app in `tui/` reads/renders the same results.
- Interactive controls: status filter (`All/OK/Warning/Detained`), arrow-key scrolling, `r` to refresh/re-run `checker.py`, `q` to exit.

## Validation
- Run `python checker.py` from project root and verify `result.csv`.
- Spot-check boundaries: 75% => OK, 74% => Warning, 65% => Warning, 64% => Detained, total=0 => Invalid.
- Run `npm start` in `tui/` (Node >= 22) and verify filter/scroll/refresh/quit behavior.
