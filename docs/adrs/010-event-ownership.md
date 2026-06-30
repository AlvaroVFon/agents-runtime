# ADR-010: Event Ownership — Strict Per-Layer Emission Matrix

## Status

Accepted

## Context

The `EventType` enum and `EventPayloads` map defined the event vocabulary of the runtime, but the _owner_ of each event was implicit. Three pre-existing violations of the implicit rule showed up while closing Phase 14:

- `AGENT_START`, `AGENT_COMPLETE`, and `AGENT_ERROR` were declared in the enum and payload map, but **no code emitted them**. Dead code in the type system.
- `Runtime.switchAgent()` changed the active agent with no event. In `PlanBuildReviewLoop`, the planner→builder→reviewer transitions were invisible in the event timeline.
- `WORKFLOW_START`, `WORKFLOW_STEP_START`, `WORKFLOW_STEP_DONE`, `WORKFLOW_COMPLETE`, `WORKFLOW_ERROR` were defined for `PlanBuildReviewLoop` to emit, but the loop never emitted them.

Each violation had a different root cause (dead code, missing event, missing emission), but the underlying issue is the same: the runtime did not state which layer is allowed to emit which events. Without that contract, every new feature re-asks the question "who owns this event?" and answers it locally. Over time, the same event would be emitted from two layers (duplication) or none (silence).

For an event-driven system whose value comes from the timeline being a faithful record of what happened, the ownership of each event is a design decision — not an implementation detail. It must be declared, documented, and pinned by tests.

## Decision

Each event is owned by exactly one layer. The owner is the only code allowed to call `eventBus.emit()` for that event type. Other layers either:

- emit their own event for the same conceptual moment, or
- correlate by `sessionId` / `workflowId` to know what happened in another layer.

### Ownership matrix

| Layer           | Emits                                                                             | Never emits                                 |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------------------- |
| `Runtime`       | `RUNTIME_*`, `STATE_*`, `MODEL_*`, `TOOL_*`, `CONTEXT_TRIM`, `AGENT_*` (all five) | `WORKFLOW_*`                                |
| Any `Loop` impl | `WORKFLOW_*`                                                                      | `RUNTIME_*`, `MODEL_*`, `TOOL_*`, `AGENT_*` |
| Subscribers     | nothing — observe only                                                            | everything                                  |

"Runtime" in the matrix is the **runtime execution layer**, not the
`Runtime` class alone. It includes:

- `Runtime` itself (`start`, `finish`, `stop`, `switchAgent`, `step`)
- `Context` (which emits `CONTEXT_TRIM` when `getWindow()` actually
  trims tokens)
- `RuntimeStateMachine` (state is observed by `Runtime`; the state
  machine stays a pure FSM and does not touch the bus)

If a future runtime-layer helper is added (e.g. a `ContextManager`
wrapper, an `OutputParser` audit hook), it falls under the same
owner. The rule is functional, not nominal: any class that the
`Runtime` composes and that fires during step execution owns its
events under the runtime layer.

`AGENT_*` lives in the Runtime because the Runtime owns the lifecycle of a single agent execution: `start()`, `switchAgent()`, `finish()`, `stop()`. The loop is the _consumer_ of these events (to correlate the planner stage with the planner's `AGENT_START`), never the emitter.

`WORKFLOW_*` lives in the Loop because the Loop owns the multi-stage orchestration: which stage is running, what stage just finished, when the whole workflow is done. The Runtime is the _consumer_ of these events (to know it has been driven through `n` stages by an outer coordinator), never the emitter.

### Event correlation

The two layers communicate by `sessionId` (Runtime) and `workflowId` (Loop), not by direct calls. A loop generates its own `workflowId` (`randomUUID()`) at `execute()` entry and embeds it in every `WORKFLOW_*` event. Consumers that want the full picture join on `sessionId` (for the Runtime timeline) and `workflowId` (for the Loop timeline).

### Emission order within a single transition

When the loop calls `Runtime.start()`:

1. Loop emits `WORKFLOW_START` (workflow announced)
2. Loop calls `Runtime.start()` → emits `RUNTIME_START`, then `AGENT_START`

When the loop calls `Runtime.switchAgent()`:

1. Loop calls `Runtime.switchAgent()` → emits `AGENT_SWITCH`
2. Loop emits `WORKFLOW_STEP_START` (next stage announced)

When the loop calls `Runtime.finish()` on a successful review:

1. Loop emits `WORKFLOW_STEP_DONE` (last stage done)
2. Loop emits `WORKFLOW_COMPLETE` (workflow done)
3. Loop calls `Runtime.finish()` → emits `AGENT_COMPLETE`, then `RUNTIME_STOP`

The outer layer (Loop) announces first, the inner layer (Runtime) emits its events, then the outer layer announces completion. This makes the JSONL timeline read as: "workflow started → runtime started → ... → runtime stopped → workflow completed".

### EventBus is a required dependency, not an optional convenience

Every class in the runtime layer that emits events takes the
`EventBus` as a **required** constructor parameter. There are no
optional buses, no `NOOP_BUS` defaults, and no `eventBus?: EventBus`
parameters. A class that emits events is committing to the
event-driven architecture; a default that "swallows" events is a
hiding pattern that turns the runtime timeline into a no-op
without any warning at the call site.

Production wiring (the `Wire` and its sub-wires) is required to
pass the bus. Tests use the `makeEventBus()` helper from
`tests/helpers/index.ts`, which returns a capturing or silent
EventBus instance — same shape, no shortcuts. TypeScript catches
every missing bus at the call site; the guardrail test
(`tests/integration/event_ownership.test.ts`) catches every
wrong-emitter at runtime.

### Guardrail test

A new integration test (`tests/integration/event_ownership.test.ts`) instantiates the full `Wire` with a mock model, runs `PlanBuildReviewLoop.execute()`, and asserts that every emitted event was emitted by its declared owner. A single violation fails the test. This pins the matrix in CI.

### Per-event ownership map

The matrix above is the rule. This is the inverse map — for every
`EventType`, who is allowed to emit it and where the call site is.

| EventType             | Owner   | Emitter                                                               | Status                  |
| --------------------- | ------- | --------------------------------------------------------------------- | ----------------------- |
| `RUNTIME_START`       | Runtime | `Runtime.start()`                                                     | emitted                 |
| `RUNTIME_STOP`        | Runtime | `Runtime.finish()` / `Runtime.stop()`                                 | emitted                 |
| `RUNTIME_STATUS`      | Runtime | `Runtime` helper `emitStatusTransition()` on every status mutation    | emitted (Phase 15)      |
| `RUNTIME_ERROR`       | Runtime | `Runtime.transitionToErrorAndThrow()` when the runtime enters error   | emitted (Phase 15)      |
| `RUNTIME_PAUSE`       | Runtime | `Runtime.pause()`                                                     | emitted (Phase 15)      |
| `RUNTIME_RESUME`      | Runtime | `Runtime.resume()`                                                    | emitted (Phase 15)      |
| `STATE_CHANGE`        | Runtime | `Runtime` helper `emitStatusTransition()` on every status mutation    | emitted (post-Phase 14) |
| `STATE_SNAPSHOT`      | Runtime | `Runtime.start()` / `Runtime.switchAgent()` / `Runtime.finish/stop()` | emitted (post-Phase 14) |
| `AGENT_START`         | Runtime | `Runtime.start()`                                                     | emitted (Phase 14)      |
| `AGENT_STEP`          | Runtime | `Runtime.step()`                                                      | emitted                 |
| `AGENT_SWITCH`        | Runtime | `Runtime.switchAgent()`                                               | emitted (Phase 14)      |
| `AGENT_COMPLETE`      | Runtime | `Runtime.finish()` / `Runtime.stop()`                                 | emitted (Phase 14)      |
| `AGENT_ERROR`         | Runtime | `Runtime.executeAgent()` (try/catch around `agent.execute()`)         | emitted (Phase 15)      |
| `MODEL_REQUEST`       | Runtime | `Runtime.executeAgent()`                                              | emitted                 |
| `MODEL_RESPONSE`      | Runtime | `Runtime.executeAgent()` (payload now includes `usage`)               | emitted                 |
| `MODEL_ERROR`         | Runtime | _(wraps `agent.execute()` throws — not yet implemented)_              | orphan — open (low)     |
| `MODEL_STREAM_CHUNK`  | Runtime | _(not yet implemented; reserved for streaming integration)_           | orphan — open (low)     |
| `TOOL_START`          | Runtime | `Runtime.executeSingleTool()`                                         | emitted                 |
| `TOOL_COMPLETE`       | Runtime | `Runtime.executeSingleTool()`                                         | emitted                 |
| `TOOL_ERROR`          | Runtime | `Runtime.executeSingleTool()`                                         | emitted                 |
| `CONTEXT_TRIM`        | Runtime | `Context.getWindow()` (only when after-tokens < before-tokens)        | emitted (post-Phase 14) |
| `WORKFLOW_START`      | Loop    | `PlanBuildReviewLoop.execute()`                                       | emitted (Phase 14)      |
| `WORKFLOW_STEP_START` | Loop    | `PlanBuildReviewLoop.execute()`                                       | emitted (Phase 14)      |
| `WORKFLOW_STEP_DONE`  | Loop    | `PlanBuildReviewLoop.execute()`                                       | emitted (Phase 14)      |
| `WORKFLOW_COMPLETE`   | Loop    | `PlanBuildReviewLoop.execute()`                                       | emitted (Phase 14)      |
| `WORKFLOW_ERROR`      | Loop    | `PlanBuildReviewLoop.execute()` (try/catch)                           | emitted (Phase 14)      |

"orphan — open" means the type is declared in the enum and payload
map, but no current code path emits it. The runtime layer is the
declared owner; the missing work is a follow-up, not a redesign.

## Consequences

### Positive

- **Single owner per event** — adding a new event means adding a row to the matrix, not arguing about who should emit it
- **No silent transitions** — the JSONL timeline of the `PlanBuildReviewLoop` now shows every planner→builder→reviewer handoff (`AGENT_SWITCH`) and every stage boundary (`WORKFLOW_STEP_START`/`DONE`)
- **Dead code removed** — `AGENT_START`/`COMPLETE`/`ERROR` are now actually emitted; the enum entries were a sign that the original design was correct but the implementation was incomplete
- **Subscribers are pure** — they cannot accidentally emit events (the only `emit` calls in the codebase are in `Runtime` and `Loop` impls; the type system doesn't enforce it but a grep does)
- **Future loops are guided** — `MapReduceLoop`, `ParallelLoop`, etc. inherit the rule: emit `WORKFLOW_*`, never `*_STEP` or `*_COMPLETE` for inner work

### Negative

- **More events in the JSONL** — three extra events per pipeline run (3× `AGENT_*` + 5× `WORKFLOW_*`). For a long-lived loop with many stages, the file grows. Acceptable: the disk-backed `FileEventStore` already caps at `EVENT_STORE_DEFAULT_MAX` in memory and the JSONL is the audit trail.
- **Loop must inject `EventBus`** — the `PlanBuildReviewLoop` constructor gains a second parameter. Tests pass a no-op bus; the wire passes the real one.
- **No compile-time enforcement** — TypeScript cannot express "this class may only emit events of these types". The matrix is enforced by a guardrail test, not the type system. If the test is deleted, the rule is gone.
- **Two IDs to track** — `sessionId` and `workflowId` are different. Consumers correlating the two timelines must read both. Acceptable: the `ExecutionContext` always carries `sessionId`; `workflowId` is local to the loop.

## Alternatives Considered

### Runtime emits `WORKFLOW_*` too (rejected)

Have the Runtime know about workflows and emit `WORKFLOW_STEP_START` before each `AGENT_STEP`. Rejected: it couples the Runtime to the multi-stage concept and makes the Runtime responsible for semantics that the loop owns. The Runtime already has enough to do (agent lifecycle, model calls, tool execution, state machine).

### One event per stage, owned by the Runtime (rejected)

Drop `WORKFLOW_*` entirely. The Runtime emits `RUNTIME_START` and `RUNTIME_STOP` per stage (fresh execution each). Rejected: it forces the loop to spin up a new `Runtime` per stage, which is a much bigger refactor and complicates the JSONL (multiple `sessionId` per logical workflow). The current design keeps one `Runtime` per `execute()` call and adds a parallel `WORKFLOW_*` timeline.

### Loop emits everything, Runtime is silent (rejected)

Have the loop emit `RUNTIME_*`, `MODEL_*`, `TOOL_*`, `AGENT_*` _and_ `WORKFLOW_*`. The Runtime would not depend on the EventBus at all. Rejected: the Runtime is the natural source of truth for what happened inside a step. The loop observing and re-emitting is duplication and can drift.

### Compile-time enforcement via discriminated EventBus (rejected)

Define `RuntimeEventBus` and `LoopEventBus` interfaces with different `emit` signatures. Rejected: the runtime and loop would need different bus implementations, which breaks the hexagonal port abstraction. The matrix is enforced by tests, which is the same level of guarantee without the type-system gymnastics.

## Revert

To revert:

- Remove the `AGENT_*` emissions from `Runtime.start()`, `Runtime.finish()`, `Runtime.stop()`, and `Runtime.switchAgent()`. Restore the original narrow `AGENT_START` and `AGENT_COMPLETE` payloads (`{ sessionId }` / `{ sessionId, totalSteps }`).
- Remove `AGENT_SWITCH` from `EventType` and the payload map.
- Remove the `EventBus` parameter from `PlanBuildReviewLoop` and the `WORKFLOW_*` emissions.
- Delete `tests/core/runtime/agent_events.test.ts`, `tests/core/loop/plan_build_review_loop.test.ts`, and `tests/integration/event_ownership.test.ts`.
- Remove the corresponding handlers from `ConsoleEventSubscriber` and counters from `StatsCollector`.

The Runtime, Agent, Tool, and Model layers are unaffected. The plain `StepLoop` is unaffected (it does not emit `WORKFLOW_*` because it has no stages).

## Changelog

- 2026-06-30: Initial draft and acceptance
- 2026-06-30: Added "Runtime" definition (the runtime layer, not the Runtime class — includes Context). Added per-event ownership map. Documented the 3 events that were orphans and are now emitted (STATE\_\*, CONTEXT_TRIM) and the 5 still-open orphans (RUNTIME_STATUS, RUNTIME_ERROR, RUNTIME_PAUSE, RUNTIME_RESUME, AGENT_ERROR, plus MODEL_ERROR / MODEL_STREAM_CHUNK as low-priority).
- 2026-06-30: Added the "EventBus is a required dependency" principle. The runtime layer's classes (`Context`, `PlanBuildReviewLoop`, `HistoryWire`) take the bus as a required parameter; no `NOOP_BUS` defaults, no `eventBus?: EventBus` shortcuts. The principle generalises: any class that emits events commits to the bus.
- 2026-06-30: Phase 15 closes the 5 previously-open orphan events: `RUNTIME_STATUS` (now emitted alongside `STATE_CHANGE` in `emitStatusTransition`), `RUNTIME_ERROR` (emitted by `transitionToErrorAndThrow`), `RUNTIME_PAUSE`/`RESUME` (new `Runtime.pause()` / `Runtime.resume()` methods, new `RuntimeStatus.PAUSED` state with `setPaused()` / `setRunning()` on the state machine), and `AGENT_ERROR` (try/catch around `agent.execute()` in `Runtime.executeAgent()`, with re-throw). The `MODEL_RESPONSE` payload now includes `usage` (which feeds the `MetricsCollector` and the cost tracker). `MODEL_ERROR` and `MODEL_STREAM_CHUNK` remain open (low priority — they require dedicated providers/streams and have no current consumer).
