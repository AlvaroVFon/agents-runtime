# AGENTS.md

## General

- always use **pnpm**
- tests use **node test runner** (`node:test`) and **native assertions** (`node:assert`)
- `describe` / `it` from `node:test`, `assert` from `node:assert`, mock via `mock.method()` from `node:test`
- **NEVER** use inline imports (`import()`)

## Code Style

- always use POO.
- files follow the pattern `name.role.ts`:
  - `name` is **snake_case** (e.g. `base`, `jsonl_logger`, `provider`)
  - `role` is the responsibility. Allowed values:
    - `interface` — domain contract (`agent.interface.ts`, `tool.interface.ts`)
    - `adapter` — concrete implementation of a core contract (`event_bus.adapter.ts`)
    - `types` — shared type/enum/constants file (`identity.types.ts`, `model.types.ts`)
    - `tool` — system tool exposed to the agent (`bash.tool.ts`, `read_file.tool.ts`)
    - `exception` — custom error class (`config_error.exception.ts`)
    - `registry` — collection with lookup semantics (`agents.registry.ts`, `tool_registry.ts`)
    - `wire` — composition root for a subsystem (`providers.wire.ts`, `tools.wire.ts`)
    - `subscriber` — event handler that reacts to bus emissions (`stats_collector.subscriber.ts`)
    - `state_machine` — finite-state pattern helper (`state_machine.ts`)
  - exceptions: utility classes without a standard role use plain names (e.g. `jsonl_history.ts`, `event_handler_registry.ts`, `identity_filesystem.ts`)
  - files with **multiple** related interfaces in one module may use the plural `name.interfaces.ts` (e.g. `runtime.interfaces.ts` contains `StepResult`, `RuntimeResult`, `RuntimeState`, `RuntimeConfig`)
- functions and variables use **camelCase**
- classes use **PascalCase**
- imports use `@/` alias with `.js` extension (`verbatimModuleSyntax`)
- use `import type` for type-only imports when possible
- **NEVER** add comments to code unless the logic is non-obvious

## Architecture

- `src/core/` — domain interfaces, abstract classes, and shared types (zero external dependencies)

  ```
  src/core/
    agent/         — Agent interface + AgentsRegistry + AgentName, AgentDescription enums
    context/       — Context class + ContextManager interface
    estimator/     — TokenEstimator interface
    events/        — EventBus interface, EventStore interface, Event types
    history/       — History interface
    logger/        — Logger interface
    model/         — Model interface + ModelOptions, ModelResponse, StreamChunk types
    provider/      — Provider interface + ProviderHealth types + ProviderId enum
    loop/          — Loop interface
    runtime/       — Runtime (incl. RuntimeStateMachine, ExecutionContext)
    tool/          — Tool abstract class + ToolRegistry + ToolCall, ToolResult types
    types/         — Shared domain types: Message, Role
  ```

- `src/adapters/` — concrete implementations of core contracts (providers, loggers, tools, utilities)

  ```
  src/adapters/
    agents/        — SimpleAgent, AgentSystem
    context/       — SlidingWindowContextManager
    estimator/     — CharDiv4TokenEstimator
    events/        — EventBusAdapter, FileEventStore, EventHandlerRegistry
    history/       — JsonlHistory, async utilities
    logger/        — ConsoleLogger, JsonlLogger adapters
    loops/         — StepLoop
    providers/     — Provider implementations (ollama/, future providers)
    tools/         — System tool implementations (ReadFile, WriteFile, Bash, ListDir)
  ```

- `src/wire/` — dependency injection / composition root (assembles core + adapters)

- `tests/` — mirrors the same path as `src/` (e.g. `src/adapters/events/` → `tests/adapters/events/`)

## Conventions

### Dependency Injection

- Providers receive SDK client via constructor
- Logger is **required** in `EventBusOptions` — always inject via constructor, never fallback
- EventStore is optional — inject via constructor when needed
- All dependencies are explicit in constructor, no globals, no singletons

### EventBus (see also eventbus-pattern skill)

- `emit()` is fire-and-forget — returns `void`. Async handlers are caught internally.
- `on()` / `once()` / `use()` return `Disposable` — always capture and dispose
- Middleware is synchronous: call `next()` to continue, omit to stop propagation
- Logger is required — compile-time error if missing
- Use `EventHandlerRegistry` to group handlers per module

### Disposable Pattern

- `on()` / `once()` / `use()` return `Disposable` with `[Symbol.dispose](): void`
- Use `using` for automatic cleanup on scope exit (TypeScript 5.2+)
- Manual cleanup: call `disposable[Symbol.dispose]()`

### EventHandlerRegistry

- Fluent API: `new EventHandlerRegistry().on(type, handler).on(type, [h1, h2]).attach(bus)`
- `attach(bus)` returns a single `Disposable` for the whole group
- Accepts single handler or array of handlers for the same event type

### Testing

- `import { describe, it, beforeEach, afterEach, mock } from 'node:test'`
- `import assert from 'node:assert'`
- Use `mock.method(obj, 'methodName')` to spy on methods
- Tests in `tests/` mirror `src/` path exactly
- Each describe block tests one class/module

## Scripts

- `pnpm check` runs linter, formatter, typecheck, and all tests
- `pnpm test` runs all tests (tsx --test)
- `pnpm test:coverage` runs tests with coverage (90% required per feature)
- `pnpm typecheck` runs `tsc --noEmit`
- `pnpm build` uses `tsc -p tsconfig.build.json`

## Modules

### Provider modules

- Each provider module implements concrete `message.adapter.ts`, `tool.adapter.ts`, `model.adapter.ts` and `provider.adapter.ts`.
- See `.opencode/skills/provider-pattern/SKILL.md` for detailed rules.

### Session data isolation

- Every `bootstrap()` call in `src/wire/wire.ts` generates a `randomUUID()`
- History (conversation messages) goes to `sessions/<uuid>_history.jsonl`
- EventBus events go to `sessions/<uuid>_events.jsonl`
- Operational errors from `JsonlHistory` use `ConsoleLogger` (stderr), not file I/O
- Each run is fully isolated — no accumulation across runs

### Component documentation

- `docs/core/` — one doc per module in `src/core/` (interfaces and contracts).
- `docs/adapters/` — adapters with meaningful design decisions.
- See `.opencode/skills/component-docs/SKILL.md` for the pattern (Responsibility + Role in system).

### Git

- conventional commits: `feat|fix|chore|refactor|test(scope): message`
- each commit is one logical work unit (one behavior change)
- tests and code go in the same commit
