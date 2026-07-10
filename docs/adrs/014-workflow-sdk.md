# ADR-014: Workflow SDK — Public Facade over Internal Wire

## Status

Accepted

## Context

The agent runtime has a hexagonal architecture with `Wire` as the composition root. Consumers must understand internal concepts (`Runtime`, `StepLoop`, `PlanBuildReviewLoop`, `EventBus`) to orchestrate multi-step agent interactions. As the runtime matures, we need a stable public API that:

- Hides internal complexity behind simple, declarative methods
- Provides a versioned contract that can evolve independently from internal refactors
- Supports common multi-agent workflow patterns without exposing orchestration internals
- Follows the existing convention of keeping `src/core/` and `src/wire/` as internal implementation details

Doing nothing means every consumer must wire their own loop compositions and understand the full internal architecture.

## Decision

We introduce a `Workflow` class in `src/public/workflow.ts` as the single public entry point for the agent-runtime library. The `Workflow` wraps `Wire` via composition (not inheritance) and exposes four workflow patterns:

- `run(agentName, task)` — single-agent execution
- `route(task, { routes, fallback })` — classify and delegate via classifier agent
- `orchestrate(task, { workers })` — decompose and delegate via orchestrator agent
- `parallel(tasks)` — concurrent execution with fail-fast

`Wire` remains at `src/wire/wire.ts` but is marked `@internal` — it is no longer exported from the package entry point. Consumers import only `{ Workflow }` and associated types.

### Public types

- `WorkflowConfig` — all fields optional, merged with config file and environment
- `WorkflowResult` — discriminated union: `{ ok: true; value: ... } | { ok: false; error: ... }`
- `RouteConfig`, `OrchestrateConfig`, `ParallelTask` — per-method configuration

### Error model

All methods return `WorkflowResult`, a discriminated union. There are no thrown exceptions from the public API — failures are encoded in the result type.

## Consequences

### Positive

- Consumers write `new Workflow().run(...)` instead of wiring `Wire` → `StepLoop` → `Runtime`
- Internal refactors (Wire, Runtime, loops) don't break the public API
- New workflow patterns (e.g. sequential chains, DAGs) can be added as new methods without changing the import path
- The `WorkflowResult` discriminated union forces consumers to handle errors explicitly (similar to Go's error handling pattern)

### Negative

- `Wire` is now an internal detail — advanced consumers who need custom composition must wait for future extension points
- Adding a new method requires careful consideration of backward compatibility
- The `Workflow` constructor must accept a comprehensive `WorkflowConfig` to cover all existing Wire configuration options

## Alternatives Considered

### No public facade — consumers use Wire directly

Rejected: Every consumer would need to understand loops, runtime, and event bus internals. The API surface would be unstable — any internal change could break consumers.

### Workflow extends Wire (inheritance)

Rejected: Inheritance would couple the public API to Wire's internal structure. Composition (Workflow wraps Wire) allows the Wire to evolve independently.

### Workflow re-exports all Wire methods

Rejected: Bloating the public API with low-level methods defeats the purpose of a simplified facade. Workflow exposes only workflow patterns.

## Revert

- Remove `src/public/workflow.ts` and its exports from `src/index.ts`
- Restore Wire's public export in `package.json`
- No existing consumers depend on Workflow yet — zero-destruct rollback

## Changelog

- 2026-07-08: Initial draft and acceptance
