---
name: component-docs
description: 'Trigger: documenting components, component docs, docs/components. Write minimal component documentation following the system pattern (Responsibility + Role + Dependencies).'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '1.1'
---

# Component Docs

## Activation Contract

Create or update a component doc when:

- A new module is added to `src/core/` (interface, type, or class)
- An existing component's responsibility or dependencies change
- The user explicitly asks to document system components

Do NOT write docs for adapters, tests, or trivial types.

## Format

Each file lives at `docs/core/{name}.md` or `docs/adapters/{name}.md`. Target 5–10 lines. Use the template in `assets/component-doc-template.md`.

## Hard Rules

- **English only**
- One file per component
- `docs/core/` — one file per module in `src/core/`. Only interfaces, types, and contracts
- `docs/adapters/` — adapters that introduce meaningful behavior or design decisions. Skip trivial wrappers
- Keep it minimal — no examples, no code blocks, no tutorials
- Update the doc when the interface or its dependencies change
- Write in plain text, no markdown extras beyond headings and bold

## Output Contract

Return:

- Path of the new or updated doc under `docs/core/` or `docs/adapters/`
- Whether the doc follows the Responsibility + Role + Dependencies format
- Any deviation from the pattern (and why)

## References

- `assets/component-doc-template.md` — the blank doc template
- `references/doc-tree.md` — current inventory of component docs
- `references/dependencies-format.md` — how to write the Dependencies section
