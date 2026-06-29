#!/usr/bin/env python3
"""Validate ADR files against the project's convention.

Usage:
    python validate_adr.py <file.md> [file.md ...]
    python validate_adr.py --all   # validate every ADR in docs/adrs/

Checks:
    - Filename: NNN-kebab-case.md (3-digit prefix, kebab-case slug)
    - Title:    # ADR-NNN: <Title> — <Subtitle>  (subtitle optional)
    - Sections: Status, Context, Decision, Consequences,
                Alternatives Considered, Revert, Changelog
    - Status:   Accepted | Proposed | Deprecated | Superseded by ADR-XXX
    - Changelog: at least one entry with a YYYY-MM-DD date

Exit code 0 if all ADRs pass, 1 otherwise.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

REQUIRED_SECTIONS = [
    "Status",
    "Context",
    "Decision",
    "Consequences",
    "Alternatives Considered",
    "Revert",
    "Changelog",
]

ALLOWED_STATUS = {"Accepted", "Proposed", "Deprecated"}
STATUS_PATTERN = re.compile(
    r"^(Accepted|Proposed|Deprecated|Superseded(?:\s+by\s+ADR-\d+)?)$"
)

FILENAME_PATTERN = re.compile(r"^(\d{3})-([a-z0-9-]+)\.md$")
TITLE_PATTERN = re.compile(r"^#\s+ADR-(\d{3}):\s+(.+)$", re.MULTILINE)
CHANGELOG_DATE_PATTERN = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")


class ValidationError:
    __slots__ = ("path", "message")

    def __init__(self, path: Path, message: str) -> None:
        self.path = path
        self.message = message


def validate(path: Path) -> list[ValidationError]:
    errors: list[ValidationError] = []

    match = FILENAME_PATTERN.match(path.name)
    if not match:
        errors.append(
            ValidationError(
                path,
                "filename must match NNN-kebab-case.md "
                "(e.g. 005-tool-contract.md)",
            )
        )
        return errors

    adr_number = match.group(1)
    content = path.read_text(encoding="utf-8")

    title_match = TITLE_PATTERN.search(content)
    if not title_match:
        errors.append(
            ValidationError(path, "missing title '# ADR-NNN: <Title>'")
        )
    else:
        title_number = title_match.group(1)
        if title_number != adr_number:
            errors.append(
                ValidationError(
                    path,
                    f"title ADR number ({title_number}) does not match "
                    f"filename number ({adr_number})",
                )
            )

    for section in REQUIRED_SECTIONS:
        pattern = re.compile(
            rf"^##\s+{re.escape(section)}\s*$", re.MULTILINE
        )
        if not pattern.search(content):
            errors.append(
                ValidationError(path, f"missing required section '## {section}'")
            )

    status_pattern_section = re.compile(
        r"^##\s+Status\s*\n+(.+?)(?=\n##|\Z)", re.MULTILINE | re.DOTALL
    )
    status_match = status_pattern_section.search(content)
    if status_match:
        status_value = status_match.group(1).strip()
        if not STATUS_PATTERN.match(status_value):
            errors.append(
                ValidationError(
                    path,
                    f"invalid Status value '{status_value}'. "
                    "Must be one of: Accepted, Proposed, Deprecated, "
                    "Superseded by ADR-XXX",
                )
            )

    changelog_pattern = re.compile(
        r"^##\s+Changelog\s*\n+(.+?)(?=\n##|\Z)", re.MULTILINE | re.DOTALL
    )
    changelog_match = changelog_pattern.search(content)
    if changelog_match:
        changelog_body = changelog_match.group(1)
        if not CHANGELOG_DATE_PATTERN.search(changelog_body):
            errors.append(
                ValidationError(
                    path,
                    "Changelog section has no YYYY-MM-DD date entry",
                )
            )

    return errors


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__, file=sys.stderr)
        return 2

    if argv == ["--all"]:
        adrs_dir = Path("docs/adrs")
        if not adrs_dir.is_dir():
            print(f"directory not found: {adrs_dir}", file=sys.stderr)
            return 2
        paths = sorted(p for p in adrs_dir.glob("*.md") if FILENAME_PATTERN.match(p.name))
        if not paths:
            print(f"no ADRs found in {adrs_dir}", file=sys.stderr)
            return 1
    else:
        paths = [Path(arg) for arg in argv]

    all_errors: list[ValidationError] = []
    for path in paths:
        if not path.is_file():
            print(f"  ✗ {path}: file not found", file=sys.stderr)
            all_errors.append(ValidationError(path, "file not found"))
            continue
        errors = validate(path)
        if errors:
            for err in errors:
                print(f"  ✗ {path}: {err.message}", file=sys.stderr)
            all_errors.extend(errors)
        else:
            print(f"  ✓ {path}")

    if all_errors:
        print(
            f"\n{len(all_errors)} error(s) across {len(paths)} file(s)",
            file=sys.stderr,
        )
        return 1

    print(f"\n{len(paths)} ADR(s) validated successfully")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
