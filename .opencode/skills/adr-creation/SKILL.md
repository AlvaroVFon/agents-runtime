---
name: adr-creation
description: 'Trigger: create ADR, write ADR, architecture decision record, document decision, ADR for this change. Create an Architecture Decision Record following the project convention in docs/adrs/.'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '1.0'
---

# ADR Creation

## Activation Contract

Create an ADR when:

- An architectural or design decision is made (interface shape, dependency choice, cross-cutting policy)
- A previously-proposed decision is accepted, deprecated, or superseded
- The user explicitly asks for an ADR ("create an ADR for this", "document this decision")

Do NOT create an ADR for:

- Bug fixes without a design decision (use a `fix:` commit and a memory entry)
- Trivial choices (default config values, single-line refactors)
- Implementation details already captured by a doc, test, or memory entry

## File location and naming

Path: `docs/adrs/NNN-kebab-case-name.md`

- `NNN` is a 3-digit zero-padded number. Find the next free number by listing `docs/adrs/`.
- `kebab-case-name` is short (3–5 words), descriptive, no filler.

Example: `007-output-parser.md`, `008-llm-response-cache.md`.

## Format

Copy `assets/adr-template.md` and fill in. Required structure:

| Section                 | Purpose                                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| Status                  | One of: `Accepted`, `Proposed`, `Deprecated`, `Superseded by ADR-XXX`  |
| Context                 | The forces at play. What problem, what constraints, what we did before |
| Decision                | What we chose, in present tense, as if already implemented             |
| Consequences            | Positive gains + negative costs as bullet lists                        |
| Alternatives Considered | Each rejected option, with reason for rejection                        |
| Revert                  | What it would take to undo this decision                               |
| Changelog               | At least one entry with a `YYYY-MM-DD` date                            |

Keep the whole file under 200 lines. ADRs are for decisions, not documentation.

## Hard Rules

- **English only**
- **File must validate** — run the validator before committing: `python3 .opencode/skills/adr-creation/scripts/validate_adr.py <file.md>` (or `--all` for the whole collection)
- **Status value is exactly one of the allowed strings** — no parenthetical enrichment, no notes. Put context in the Changelog if needed.
- **Numbering is monotonic** — never reuse a number, even for a deprecated ADR. Supersession is recorded in the Status field of the new ADR.
- **One decision per ADR** — if you need to document two related decisions, write two ADRs and cross-reference them
- **Title uses `—` (em dash)** between the title and the subtitle, not `--` or `-`
- **No code blocks in Status or Changelog** — prose only
- **Update the ROADMAP** when a new ADR is created or its status changes (the `## ADRs` table in `ROADMAP.md`)

## Validation

The validator (`scripts/validate_adr.py`) checks:

- Filename: `NNN-kebab-case.md`
- Title: `# ADR-NNN: ...`
- All 7 required sections present
- Status value matches the allowed set
- Changelog contains at least one `YYYY-MM-DD` date

Run it on a single file or the whole collection:

```bash
python3 .opencode/skills/adr-creation/scripts/validate_adr.py docs/adrs/007-output-parser.md
python3 .opencode/skills/adr-creation/scripts/validate_adr.py --all
```

Exit code 0 = pass, 1 = errors. The validator is the source of truth for the format.

## Workflow

1. Determine the next number: `ls docs/adrs/` and pick `max + 1`
2. Copy `assets/adr-template.md` to `docs/adrs/{NNN}-{name}.md`
3. Fill in the sections — keep prose tight
4. Run the validator on the new file. Fix any reported errors
5. Run the validator with `--all` to confirm no regressions in the existing collection
6. Update `ROADMAP.md`: add a row to the `## ADRs` table
7. Commit: `docs(adr): ADR-NNN <Title>` (or `docs(adr): accept/reject/supersede ADR-NNN` for status changes)

## Output Contract

Return:

- Path of the new ADR
- Validation result (which checks passed / which failed)
- Any ROADMAP.md updates required
- Whether the file was created from the template
