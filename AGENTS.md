# AGENTS.md

## General

- always use **pnpm**
- tests use **node test runner** (`node:test`) and **native assertions** (`node:assert`)
- `describe` / `it` from `node:test`, `assert` from `node:assert`, mock via `mock.method()` from `node:test`
- **NEVER** use inline imports (`import()`)

## Code Style

- always use POO
- files follow the pattern `name_role.ts`:
  - `name` is **snake_case**
  - `role` is the responsibility. Allowed values:
    - `interface` — domain contract
    - `types` — shared type/enum/constants file
    - `tool` — system tool exposed to the agent
    - `exception` — custom error class
    - `registry` — collection with lookup semantics
    - `wire` — composition root for a subsystem
    - `subscriber` — event handler that reacts to bus emissions
    - `state_machine` — finite-state pattern helper
  - domain classes without a standard role use plain names (e.g. `simple_agent.ts`, `step_loop.ts`, `jsonl_history.ts`, `event_handler_registry.ts`)
  - files under `@adapters/` with adapter role omit the suffix: `config_service.ts` (not `config_service_adapter.ts`)
  - files with **multiple** related interfaces may use plural `name_interfaces.ts`
- functions and variables use **camelCase**
- classes use **PascalCase**
- imports use `@core/`, `@adapters/`, or `@/` aliases with `.js` extension (`verbatimModuleSyntax`)
- use `import type` for type-only imports when possible
- **NEVER** add comments to code unless the logic is non-obvious

## Architecture

Hexagonal. `src/core/` defines ports and the few transversal
classes that implement them. `src/adapters/` provides concrete
implementations. `src/wire/` is the composition root. `tests/`
mirrors `src/`. Per-component contracts and design decisions live
in `docs/core/`, `docs/adapters/`, and `docs/wire/`.

## Conventions

- **Component docs**: every core module and meaningful adapter has a
  one-pager in `docs/core/` or `docs/adapters/`. Pattern in the
  `component-docs` skill.
- **Subsystem patterns**: domain knowledge for specific subsystems
  lives in `.opencode/skills/`. Use `eventbus-pattern`,
  `tool-pattern`, `provider-pattern` when touching those subsystems.
  Loaded on-demand, not eagerly.
- **Roadmap updates**: use the `update-roadmap` skill when a phase
  changes status, a new phase/component/ADR/learning is added, or the
  Next/Investigations sections need to be updated. ROADMAP.md is
  forward-looking and lean (~100 lines); session history lives in
  CHANGELOG.md.
- **ADRs**: architectural decisions are recorded in `docs/adrs/`. Use
  the `adr-creation` skill when proposing or superseding one.
- **Session isolation**: every `bootstrap()` generates a fresh UUID.
  History → `sessions/history/<sessionId>.jsonl`, events →
  `sessions/events/<sessionId>.jsonl`, metrics →
  `sessions/metrics/<sessionId>.jsonl`. Each run is isolated
  under one `sessionsDir` root (see ADR-012).

## Scripts

- `pnpm check` runs linter, formatter, typecheck, and all tests
- `pnpm test` runs all tests (tsx --test)
- `pnpm test:coverage` runs tests with coverage (90% required per feature)
- `pnpm typecheck` runs `tsc --noEmit`
- `pnpm build` uses `tsc -p tsconfig.build.json`

## Git

- conventional commits: `feat|fix|chore|refactor|test(scope): message`
- each commit is one logical work unit (one behavior change)
- tests and code go in the same commit
