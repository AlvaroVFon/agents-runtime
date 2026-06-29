---
name: component-docs
description: 'Trigger: documenting components, component docs, docs/components, subsystem docs, workflow docs. Write minimal component documentation following the system pattern (Responsibility + Role + Dependencies).'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '1.2'
---

# Component Docs

## Activation Contract

Create or update a component doc when:

- A new module is added to `src/core/` (interface, type, or class)
- A new adapter with meaningful behavior is added to `src/adapters/`
- A new subsystem or workflow needs documentation (must be explicit — see below)
- An existing component's responsibility or dependencies change
- The user explicitly asks to document system components

Do NOT write docs for adapters, tests, or trivial types.

### Subsystem and workflow docs

The skill also covers `docs/subsystems/` and `docs/workflows/` — long-form documentation for components whose contract IS the documentation (e.g. `Tool` has the `Tool` interface inline because the contract is the doc). These docs are explicitly opted in, not auto-generated for every `src/core/` module. If you are not sure whether a doc belongs here, ask before creating one.

## Format

Each file lives under one of:

- `docs/core/{name}.md` — one per `src/core/` module (interface, type, or contract)
- `docs/adapters/{name}.md` — adapters with meaningful behavior or design decisions
- `docs/subsystems/{name}.md` — long-form component docs (opt-in)
- `docs/workflows/{name}.md` — pipeline / loop docs (opt-in)

Use the template in `assets/component-doc-template.md` for the minimal pattern (5-10 lines, H1 + three bold sections).

## Hard Rules

- **English only**
- One file per component
- `docs/core/` — one file per module in `src/core/`. Only interfaces, types, and contracts
- `docs/adapters/` — adapters that introduce meaningful behavior or design decisions. Skip trivial wrappers
- `docs/subsystems/` and `docs/workflows/` — opt-in only. Use them when a component's contract, history, or rationale needs more than 10 lines to explain
- Keep it minimal — no examples, no code blocks, no tutorials (except when the contract IS the documentation)
- Update the doc when the interface or its dependencies change
- Write in plain text, no markdown extras beyond headings and bold
- Hard limit: 50 lines. Move long-form content to `docs/subsystems/`, `docs/workflows/`, or `references/` when a doc grows past this

## Subsystem docs (opt-in)

Some components deserve more than the minimal pattern. Examples:

- `docs/core/tool.md` — the `Tool` interface is the documentation. Inline code block + structure (4 H2 sections) is justified because the contract is what the doc is explaining.
- A future `docs/subsystems/cache.md` might document the tool result cache design across `ResultCache`, `InMemoryResultCache`, and the runtime integration.

The rule: a subsystem doc is justified when the doc's structure mirrors the component's structure, and the alternative (10-line minimal doc + references/) loses important context.

## Output Contract

Return:

- Path of the new or updated doc
- Whether the doc follows the minimal pattern or the subsystem pattern
- Whether `**Dependencies**:` lists real import paths
- Any deviation from the pattern (and why)

## References

- `assets/component-doc-template.md` — the blank doc template (minimal pattern)
- `references/doc-tree.md` — current inventory of component docs
- `references/dependencies-format.md` — how to write the Dependencies section
- `scripts/validate_component_doc.py` — validates the pattern, called with `--all` for the whole collection
