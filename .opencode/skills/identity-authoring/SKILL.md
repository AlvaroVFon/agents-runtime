---
name: identity-authoring
description: 'Trigger: create identity, new identity, author identity, write pattern, add reasoning profile, identity for <topic>. Create or modify an identity profile in identities/ following the project convention.'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '1.0'
---

# Identity Authoring

## Activation Contract

Create a new identity when:

- The user explicitly asks to create one ("create a new identity for X", "add an identity for code reviews", "I need a debugging identity")
- A new domain emerges that none of the 3 seed identities cover (perf, accessibility, data modeling, etc.)
- A reviewer or collaborator needs a different reasoning toolkit than what exists

Modify an existing identity when:

- The user asks to update, refine, or extend one
- Real-world usage shows a section is missing or unhelpful
- A pattern in the identity has been found to be wrong or misleading

Do NOT modify identities to:

- Add platitudes that "feel like good practice" but provide no actionable guidance
- Match an existing identity (use the existing one instead)
- Replace a section with something less specific

## File structure

An identity is a directory under `identities/`:

```
identities/<kebab-case-name>/
  identity.json              ← required: the profile
  principles/                ← optional but recommended
    <principle-slug>.md
    ...
  anti-patterns/             ← optional but recommended
    <antipattern-slug>.md
    ...
  examples/                  ← optional but recommended
    <walkthrough-slug>.md
    ...
  references/                ← optional
    <reference-slug>.md
    ...
```

Naming:
- `<kebab-case-name>` — directory name, also the identity's `name` field. Must be lowercase, hyphen-separated, no spaces. Use a role/archetype name, not a topic (e.g. `senior-debugger`, not `debugging`).
- `<*-slug>` — file slug, also the `## ` heading in the markdown. Should be the *framework* name, not a category (e.g. `hypothesis-driven.md`, not `principles-1.md`).

## identity.json schema

```json
{
  "name": "senior-debugger",
  "tagline": "Hypothesis-driven debugging specialist.",
  "description": "Use when investigating non-trivial bugs, race conditions, flaky tests, or unexpected behavior. Forms hypotheses, designs minimal experiments, isolates variables before changing code.",
  "roleAffinity": ["builder", "reviewer"]
}
```

| Field         | Type     | Constraints                                                                 |
| ------------- | -------- | --------------------------------------------------------------------------- |
| `name`        | string   | Required. Must match the directory name. Kebab-case, lowercase.            |
| `tagline`     | string   | Required. One sentence (~10 words). What does this identity do?            |
| `description` | string   | Required. 1–3 sentences. When should an agent assume this identity?         |
| `roleAffinity`| string[] | Required. At least one. Values: `planner`, `builder`, `explorer`, `general`, `reviewer`. |

Validation runs at startup — if the JSON is malformed or required fields are missing, the identity will fail to load. Errors include the field and the message.

## Content quality — the make-or-break factor

The identity system's value is **entirely dependent on pattern quality**. A library of platitudes is worse than no library. Every markdown file in an identity must pass the test:

> **"Would a senior engineer find this framework actionable, or is it obvious?"**

If it's obvious, it doesn't belong in the library.

### Good pattern (concrete, actionable, specific)

- Numbered framework with 4–7 steps
- Heuristics that name specific tools or techniques (`git bisect`, `opendir`, parameterized queries)
- Anti-patterns that show the wrong code, not just "don't do X"
- Worked example with real data (a real bug, a real decision, a real number)

### Bad pattern (platitudes any LLM already knows)

- "Think about the problem"
- "Consider edge cases"
- "Be thorough"
- "Test your code"
- "Don't be careless"

If you find yourself writing "be", "consider", "ensure", "always", "never" without a specific mechanism — STOP. Rewrite with the mechanism.

The seed identity tests include an anti-platitude check. The check fails if the content contains obvious platitudes. Run the test before committing.

## Markdown file format

Each pattern/anti-pattern/example file is a standalone markdown document. Suggested structure:

```markdown
# <Framework Name>

<One-paragraph summary of what this framework is for>

## Framework

1. Step one
2. Step two
...

## Heuristics

- Specific, actionable rule with a tool or technique named
- ...

## Worked example (optional but encouraged)

<Real scenario with concrete numbers, commands, or code>

## When NOT to use (optional)

- Conditions where this framework does not apply
```

Length: 100–400 lines per file. Shorter is better than longer, but only if it stays actionable.

## Hard Rules

- **English only** — content, comments, code examples, all English
- **No comments in code blocks** — code should speak for itself, comments are noise
- **No references to "this prompt" or "the agent"** — write as if the reader is a human engineer
- **Name a real tool or technique in every heuristic** — vague rules are forgettable
- **The example must be specific** — "race condition in a job queue" not "a complex system"
- **Quality over quantity** — 2 sharp principles beat 5 mediocre ones
- **JSON must validate** — start the runtime once after creating; malformed JSON fails the registry

## Workflow

1. **Decide the archetype** — what is this identity *for*? A role, a method, a domain? One sentence.
2. **Decide the sections** — at minimum: 1 principle + 1 anti-pattern. Examples are highly encouraged.
3. **Copy the template** from `assets/identity-template/` to `identities/<name>/`
4. **Edit `identity.json`** — name, tagline, description, roleAffinity
5. **Write the principles first** — these are the most valuable content
6. **Write the anti-patterns** — things the agent should explicitly avoid
7. **Write one example** — a worked walkthrough. This is the highest-leverage content.
8. **Run the seed test** to validate: `pnpm exec tsx --test tests/integration/seed_identities.test.ts` (you may need to add the new identity to the test's expected list)
9. **Run the full test suite** to verify nothing else broke: `pnpm test`
10. **Commit**: `feat(identities): add <name> identity`

## Validation checklist (before commit)

- [ ] `identity.json` validates (no error when runtime starts)
- [ ] Tagline is one sentence, ~10 words
- [ ] Description explains *when* to use the identity
- [ ] `roleAffinity` has at least one valid value
- [ ] Every heuristic names a specific tool, technique, or constraint
- [ ] Every anti-pattern shows the *wrong* code or behavior
- [ ] Every example has real data (numbers, names, commands)
- [ ] No platitudes ("be thorough", "consider edge cases", "be careful")
- [ ] No comments inside code blocks
- [ ] All files are English
- [ ] Tests pass

## Output Contract

Return:

- Path of the new identity directory
- List of files created (with one-line description of each)
- Validation result (registry test + full test suite)
- The identity's `roleAffinity` and which existing agent roles would benefit from it

## References

- `assets/identity-template/` — blank template directory to copy
- `references/quality-checklist.md` — the anti-platitude rules in detail
- `references/seed-inventory.md` — the 3 seed identities and what they cover
