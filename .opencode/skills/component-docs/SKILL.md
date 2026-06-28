---
name: component-docs
description: 'Trigger: documenting components, component docs, docs/components. Write minimal component documentation following the system pattern.'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '1.0'
---

# Component Docs

## Activation Contract

Create or update a component doc when:

- A new module is added to `src/core/` (interface, type, or class)
- An existing component's responsibility or dependencies change
- The user explicitly asks to document system components

Do NOT write docs for adapters, tests, or trivial types.

## Format

Each file lives at `docs/core/{name}.md` or `docs/adapters/{name}.md`. Target 5–10 lines.

```markdown
# {Component Name}

**Responsibility**: One sentence — what the interface/class provides.

**Role in the system**: 2–3 sentences explaining how this component
fits in the architecture, who depends on it, and what it enables.

**Dependencies**: Core modules it imports from (list paths or names).
```

## Hard Rules

- **English only**
- One file per component
- `docs/core/` — one file per module in `src/core/`. Only interfaces, types, and contracts.
- `docs/adapters/` — adapters that introduce meaningful behavior or design decisions. Skip trivial wrappers.
- Keep it minimal — no examples, no code blocks, no tutorials
- Update the doc when the interface or its dependencies change
- Write in plain text, no markdown extras beyond headings and bold

## Dependencies section format

List each dependency as a path to its core interface file:

```markdown
**Dependencies**:

- `@/core/model/model.interface.ts` (Model)
- `@/core/types/message.ts` (Message)
```

When there are no dependencies, write:

```markdown
**Dependencies**: None
```

## Documentation tree

```
docs/
  core/          ← one per src/core/ module
    runtime.md
    events.md
    model.md
    provider.md
    tool.md
    agent.md
    history.md
    context.md
    loop.md
    config.md
    logger.md
    estimator.md
    types.md
  adapters/      ← adapters with meaningful design decisions
    event-bus.adapter.md
    file-event-store.adapter.md
    console-event.subscriber.md
    stats-collector.subscriber.md
    jsonl-history.adapter.md
```

## Output Contract

Return:

- Files created or updated under `docs/core/` or `docs/adapters/`
- Whether the doc follows the Responsibility + Role in the system format
- Any deviation from the pattern (and why)
