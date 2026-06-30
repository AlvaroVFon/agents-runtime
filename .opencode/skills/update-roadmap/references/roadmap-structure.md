# ROADMAP.md Structure

Exact section layout with line budgets. Total target: ~100 lines, hard max 120.

## Layout

```
# Agent Runtime — Roadmap
  Line 1: one-sentence description
  Line 2: blank
  Line 3: status + estimate (bold)

## Stack
  1 line: tech stack with · separators

## Phases
  Header line + separator + 19 data rows
  ~22 lines

## (optional: **Order** note)
  1 line: "13 → 14 → 15 (chain). 17, 18 parallelizable after 13."

## Components
  Header line + separator + ~16 data rows (Component + Responsibility only)
  ~18 lines

## ADRs
  Header + ~6 bullets (one per ADR)
  ~8 lines

## Learnings
  Header + 2-3 bullets
  ~4 lines

## Next
  Header + separator + 2 data rows
  ~5 lines

## Investigations
  Header + 3-4 bullets
  ~5 lines

## History
  Header + separator + ~15 data rows (Task + Phase)
  ~17 lines
```

## Line budget by section

| Section | Budget | Reason |
| ------- | ------ | ------ |
| Header | 5 | Title + tagline + status |
| Stack | 3 | One-liner + heading |
| Phases | 22 | 19 rows + structure |
| Order | 1 | Optional context |
| Components | 18 | Reference for what exists |
| ADRs | 8 | Index, not detail |
| Learnings | 4 | Index, not detail |
| Next | 5 | Priorities only |
| Investigations | 5 | Forward-looking |
| History | 17 | Concise table |
| **Total** | **~95** | Target 100, max 120 |

## When ROADMAP grows past 120 lines

1. Check the History section — if it has > 15 rows, move older entries to CHANGELOG
2. Check the Investigations section — if > 5 items, move resolved ones to CHANGELOG
3. Check the Components table — if > 20 rows, split into "Core" and "Adapters" or move to docs/
4. Never add new sections to ROADMAP — add them to CHANGELOG or docs/ instead

## What NOT to add (ever)

- Progress bars
- ASCII architecture diagrams
- Phase detail writeups (files touched, design notes)
- "Recommended execution order" as a separate section
- "Next session pending" as a separate section
- Session-by-session history beyond the 15-row History table
