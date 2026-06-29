#!/usr/bin/env python3
"""Validate component docs against the system pattern.

Usage:
    python validate_component_doc.py <file.md> [file.md ...]
    python validate_component_doc.py --all   # validate every doc in docs/

A valid component doc is 5-10 lines, has a single H1 title matching the
filename, three bold sections (Responsibility, Role in the system,
Dependencies), and no code blocks or extra headings.

Exit code 0 if all docs pass, 1 otherwise.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

REQUIRED_SECTIONS = ["Responsibility", "Role in the system", "Dependencies"]
SECTION_PATTERN_TPL = r"^\*\*{}\*\*:\s*(.+)$"

ALLOWED_DIRS = {Path("docs/core"), Path("docs/adapters"), Path("docs/subsystems"), Path("docs/workflows")}
MAX_LINES_WARNING_SOFT = 10
MAX_LINES_WARNING_HARD = 50

SECTION_RE = {section: re.compile(SECTION_PATTERN_TPL.format(re.escape(section)), re.MULTILINE) for section in REQUIRED_SECTIONS}
H1_PATTERN = re.compile(r"^#\s+(.+)$", re.MULTILINE)
FENCE_PATTERN = re.compile(r"^```", re.MULTILINE)


class Issue:
    __slots__ = ("path", "level", "message")

    def __init__(self, path: Path, level: str, message: str) -> None:
        self.path = path
        self.level = level
        self.message = message


def validate(path: Path) -> list[Issue]:
    issues: list[Issue] = []

    try:
        rel = path.resolve().relative_to(Path.cwd().resolve())
    except ValueError:
        rel = path
    if rel.parent not in ALLOWED_DIRS:
        issues.append(
            Issue(
                path,
                "error",
                f"path must be under docs/core/ or docs/adapters/ (got {rel.parent})",
            )
        )
        return issues

    if path.suffix != ".md":
        issues.append(Issue(path, "error", "file extension must be .md"))
        return issues

    content = path.read_text(encoding="utf-8")
    lines = content.splitlines()

    h1_matches = list(H1_PATTERN.finditer(content))
    if len(h1_matches) == 0:
        issues.append(Issue(path, "error", "missing H1 title ('# Component Name')"))
    elif len(h1_matches) > 1:
        issues.append(
            Issue(
                path,
                "error",
                f"multiple H1 titles found ({len(h1_matches)}); only one is allowed",
            )
        )
    else:
        title = h1_matches[0].group(1).strip()
        if not re.match(r"^[A-Z][A-Za-z0-9]+$", title):
            issues.append(
                Issue(
                    path,
                    "warning",
                    f"title '{title}' is not PascalCase (e.g. 'EventBusAdapter')",
                )
            )

    if FENCE_PATTERN.search(content):
        issues.append(
            Issue(
                path,
                "warning",
                "code block present — allowed only when the contract is the documentation (e.g. Tool). Move examples to references/ when possible.",
            )
        )

    extra_headings = re.findall(r"^#{2,}\s+.+$", content, re.MULTILINE)
    if extra_headings:
        is_subsystem = rel.parent in {
            Path("docs/subsystems"),
            Path("docs/workflows"),
        }
        if is_subsystem:
            pass
        else:
            issues.append(
                Issue(
                    path,
                    "warning",
                    f"extra headings present: {[h.split(' ', 1)[1] for h in extra_headings]}. "
                    "Core component docs use only H1 + bold sections. "
                    "Consider moving this doc to docs/subsystems/ if the structure is essential.",
                )
            )

    for section in REQUIRED_SECTIONS:
        match = SECTION_RE[section].search(content)
        if not match:
            issues.append(
                Issue(path, "error", f"missing '**{section}**:' section")
            )
        elif not match.group(1).strip():
            issues.append(
                Issue(path, "error", f"'**{section}**:' section is empty")
            )

    resp_match = SECTION_RE["Responsibility"].search(content)
    if resp_match:
        text = resp_match.group(1).strip()
        if not text.endswith("."):
            issues.append(
                Issue(
                    path,
                    "warning",
                    "Responsibility should end with a period",
                )
            )

    deps_match = SECTION_RE["Dependencies"].search(content)
    if deps_match:
        deps_text = deps_match.group(1).strip()
        if deps_text == "None":
            pass
        else:
            items = [item.strip() for item in deps_text.split(",")]
            for item in items:
                if not item:
                    issues.append(
                        Issue(
                            path,
                            "error",
                            "Dependencies list has an empty entry (trailing or doubled comma?)",
                        )
                    )

    if len(lines) > MAX_LINES_WARNING_HARD:
        issues.append(
            Issue(
                path,
                "error",
                f"doc is {len(lines)} lines (hard limit: {MAX_LINES_WARNING_HARD}). Move long-form content to references/.",
            )
        )
    elif len(lines) > MAX_LINES_WARNING_SOFT:
        issues.append(
            Issue(
                path,
                "warning",
                f"doc is {len(lines)} lines (soft target: 5-{MAX_LINES_WARNING_SOFT})",
            )
        )

    return issues


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__, file=sys.stderr)
        return 2

    if argv == ["--all"]:
        paths: list[Path] = []
        for d in sorted(ALLOWED_DIRS):
            if d.is_dir():
                paths.extend(sorted(d.glob("*.md")))
        if not paths:
            print("no component docs found", file=sys.stderr)
            return 1
    else:
        paths = [Path(arg) for arg in argv]

    errors = 0
    warnings = 0
    for path in paths:
        if not path.is_file():
            print(f"  ✗ {path}: file not found", file=sys.stderr)
            errors += 1
            continue
        issues = validate(path)
        if not issues:
            print(f"  ✓ {path}")
            continue
        for issue in issues:
            marker = "✗" if issue.level == "error" else "!"
            print(f"  {marker} {path}: [{issue.level}] {issue.message}", file=sys.stderr)
            if issue.level == "error":
                errors += 1
            else:
                warnings += 1

    if errors:
        print(
            f"\n{errors} error(s), {warnings} warning(s) across {len(paths)} file(s)",
            file=sys.stderr,
        )
        return 1

    print(f"\n{len(paths)} doc(s) validated ({warnings} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
