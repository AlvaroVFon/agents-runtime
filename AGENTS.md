# AGENTS.md

## General

- always use **pnpm**
- tests use **node test runner** and **native assertions** module

## Code Style

- always use POO.
- folders and files use **snake case**
- functions ans variables use **camel case**
- classes use **Pascal case**

## Scripts

- `pnpm check` runs linter, formatter and typecheck.
- `pnpm test` run all test
- `pnpm test:coverate` (90% required in every feature)
- `pnpm build` uses tsconfig.json config

## Modules

### Provider modules

- Each provider module implements concrete message_adapter, tool_adapter, model_adapter and provider_adapter.
