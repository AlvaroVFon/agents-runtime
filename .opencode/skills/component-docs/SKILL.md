---
name: component-docs
description: "Trigger: documenting components, component docs, docs/components. Write minimal component documentation following the system pattern."
license: MIT
metadata:
  author: "agent-runtime"
  version: "1.0"
---

# Component Docs

## Activation Contract

Create or update a component doc when:
- A new module is added to `src/core/` (interface, type, or class)
- An existing component's responsibility or dependencies change
- The user explicitly asks to document system components

Do NOT write docs for adapters, tests, or trivial types.

## Format

Each file lives at `docs/components/{name}.md`. Target 5–10 lines.

```markdown
# {Component Name}

**Responsibility**: One sentence — what the interface/class provides.

**Role in the system**: 2–3 sentences explaining how this component
fits in the architecture, who depends on it, and what it enables.

**Dependencies**: Core modules it imports from (list paths or names).
```

## Hard Rules

- **English only**
- One file per component in `src/core/` subdirectory
- Do not reference adapters, implementations, or tests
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

## Existing components (`src/core/`)

| Component | File | Status |
|-----------|------|--------|
| Agent | `docs/components/agent.md` | Missing |
| Config | `docs/components/config.md` | Missing |
| Context | `docs/components/context.md` | Missing |
| Estimator | `docs/components/estimator.md` | Missing |
| Events | `docs/components/events.md` | Missing |
| History | `docs/components/history.md` | Missing |
| Logger | `docs/components/logger.md` | Missing |
| Loop | `docs/components/loop.md` | Missing |
| Model | `docs/components/model.md` | Missing |
| Provider | `docs/components/provider.md` | Missing |
| Runtime | `docs/components/runtime.md` | Missing |
| Tool | `docs/components/tool.md` | Missing |
| Types | `docs/components/types.md` | Missing |

## Output Contract

Return:
- Files created or updated under `docs/components/`
- Whether the doc follows the Responsibility + Role in the system + Dependencies format
- Any deviation from the pattern (and why)
