# AGENTS.md

## General

- always use **pnpm**
- tests use **node test runner** and **native assertions** module

## Code Style

- always use POO.
- folders and files use **snake case**
- functions ans variables use **camel case**
- classes use **Pascal case**
- imports use `@/` alias with `.js` extension (`verbatimModuleSyntax`)

## Architecture

- `src/core/` — domain interfaces and abstract classes (zero external dependencies)
- `src/libs/` — infrastructure implementations (adapters, providers, loggers)
- `src/types/` — shared domain types
- `src/exceptions/` — error hierarchy (base `AppError`)

## Conventions

- providers receive SDK client via constructor (DI)
- infrastructure files use `_adapter.ts` suffix
- tests in `tests/` mirror the same path as `src/`

## Scripts

- `pnpm check` runs linter, formatter and typecheck.
- `pnpm test` run all test
- `pnpm test:coverate` (90% required in every feature)
- `pnpm build` uses tsconfig.json config

## Modules

### Provider modules

- Each provider module implements concrete message_adapter, tool_adapter, model_adapter and provider_adapter.

### Git

- conventional commits: `feat|fix|chore|refactor|test(scope): message`
- each commit is one logical work unit
