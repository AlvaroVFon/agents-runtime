---
name: update-roadmap
description: "Trigger: phase complete, phase started, new phase, status change, ADR created, update roadmap, update changelog. Update ROADMAP.md and CHANGELOG.md following the single-source-of-truth pattern."
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: "1.0"
---

# Update Roadmap

## Activation Contract

Load this skill when:

- A phase transitions to complete (✅) or started (in progress)
- A new phase is added to the plan
- A new component is built that belongs in the Components table
- An ADR is created, accepted, superseded, or proposed
- A new learning is documented in `docs/learnings/`
- The "Next" section needs updating (priorities changed)
- The user asks to update, refresh, or sync the roadmap or changelog
- An open investigation is resolved or a new one is identified

## File split

ROADMAP.md is **forward-looking and lean** (~100 lines). CHANGELOG.md is **session history**. Never mix them.

| Goes in ROADMAP.md | Goes in CHANGELOG.md |
| ------------------ | -------------------- |
| Phase status (⬜ / 🟡 / ✅) | Detailed design notes for a phase |
| New phase row | File manifests and code changes |
| New component row | Session-by-session task list |
| ADR index (one bullet) | ADR detail (link only) |
| Learning title (one bullet) | Learning body (link only) |
| Next priorities | Why a decision was made |
| Open investigations | — |

## Hard Rules

- **Phases table is the single source of truth for status.** Never add a separate "Progress" section, progress bars, or duplicate status indicators elsewhere in ROADMAP.
- **No ASCII architecture diagrams.** The Components table covers what the runtime contains.
- **No verbose phase details in ROADMAP.** When a phase completes, the detailed writeup goes in CHANGELOG.md. ROADMAP only flips the state emoji.
- **No `Phase` or `State` columns in the Components table.** Both are derivable from the phases table.
- **ADRs are one bullet each.** Format: `- ADR-XXX: title (Status)`. No separate table column for status if it can fit in the bullet.
- **History section is a 2-column table** (Task + Phase). Keep it to ~15 rows. Older sessions go to CHANGELOG.md.
- **ROADMAP target: ~100 lines, hard max 120.** If it grows past this, the extra content belongs in CHANGELOG.md or a doc.
- **Status emoji semantics:** `⬜` not started · `🟡` in progress · `✅` complete.

## Decision Gates

| Change | Action |
| ------ | ------ |
| Phase completed | Flip status in Phases table → add session to CHANGELOG |
| Phase started | Flip status to `🟡` → add entry to CHANGELOG "Started" section |
| New phase added | Append row to Phases table with next available number |
| New component built | Append row to Components table (Responsibility only) |
| New ADR created | Add bullet to ADRs section + link to `docs/adrs/NNN-*.md` |
| Learning discovered | Add bullet to Learnings section + link to `docs/learnings/NNN-*.md` |
| Priority changed | Reorder Next section; move completed items out |
| New investigation | Append bullet to Investigations section |
| Investigation resolved | Remove bullet; add to CHANGELOG as a learning if notable |

## Execution Steps

1. Identify the change type from the activation triggers
2. Read the current `ROADMAP.md` to find the right section
3. Apply the change following the file split table
4. If a phase completes, also write the session entry to `CHANGELOG.md`
5. Verify line count: `wc -l ROADMAP.md` — must stay under 120
6. Run `pnpm check` (formatter, typecheck, tests)

### Phase completion checklist

When marking a phase ✅:

- [ ] Phases table row updated (state emoji)
- [ ] History section gets a one-line entry (Task + Phase)
- [ ] CHANGELOG.md gets a new section with design notes, files touched, decisions
- [ ] ADRs created during the phase are listed in the ADRs section
- [ ] Components table updated if new components shipped

## Output Contract

Return:

- Sections of ROADMAP.md that changed
- Whether CHANGELOG.md was also updated
- New line count of ROADMAP.md
- `pnpm check` result

## References

- `references/roadmap-structure.md` — exact section layout and line budgets
- `references/change-examples.md` — worked examples for each change type
