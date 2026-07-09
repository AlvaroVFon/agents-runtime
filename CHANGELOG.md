# Changelog

Session-level history of completed work. For forward-looking roadmap, see `ROADMAP.md`.

## Structured delegation — ROUTE/ORCHESTRATION output strategies + permission matrix

Added dedicated output strategies for classifier (`OutputKind.ROUTE`) and
orchestrator (`OutputKind.ORCHESTRATION`) with structured contracts, and
scoped the `DelegateAgentTool` with a `allowedTargets` permission matrix.

### ROUTE and ORCHESTRATION output strategies

- `OutputKind.ROUTE` → `RouteOutputStrategy` — validates `category`,
  `targetAgent`, `task`, `result`. Classifier now uses this (was `GENERAL`).
- `OutputKind.ORCHESTRATION` → `OrchestrationOutputStrategy` — validates
  `objective`, `subtaskResults[]`, `finalSummary`. Orchestrator now uses
  this (was `GENERAL`).
- `RouteOutput` and `OrchestrationOutput` types added to `types.ts`.
- `ADR-019` created documenting the structured routing contracts.
- `ADR-016` corrected with `ORCHESTRATION` naming and field alignment.

### Delegation permission matrix

- `DelegateAgentTool` constructor accepts optional `allowedTargets: AgentName[]`.
  When non-empty, `execute()` validates the target is in the list; empty = unrestricted.
- `Workflow.route()` scopes the classifier's delegate tool to configured
  routes and fallback agents.
- `Workflow.orchestrate()` scopes the orchestrator's delegate tool to
  configured workers.

### Files touched

`src/core/agent/agent_types.ts`, `src/core/agent/output/types.ts`,
`src/core/agent/output/registry.ts`,
`src/core/agent/output/strategies/route_output_strategy.ts` (new),
`src/core/agent/output/strategies/orchestration_output_strategy.ts` (new),
`src/core/tool/delegate_agent_tool.ts`, `src/app/sdk/workflow.ts`,
`docs/adrs/016-agent-output-strategies.md`,
`docs/adrs/019-delegate-output-contracts.md` (new),
plus 4 test files.

### Test count

639 (was 628). 11 new tests: route/orchestration output parsing + allowedTargets validation.

## SDK refinements — Agent consolidation, type safety, workflow defaults

Consolidated the agent set from 5 to 4 pre-registered agents, removed dead
`RouteOutput`/`OrchestrateOutput` code, added type-safe `AgentName` enum to
the SDK, and made workflow config optional with defaults from registered agents.

### Agent consolidation (ADR-017)

- **General merged into Builder**: Builder now has all tools (read, write, list,
  grep, bash + identity). General agent removed.
- **Dead strategies deleted**: `RouteOutputStrategy`, `OrchestrateOutputStrategy`,
  `RouteOutput`, `OrchestrateOutput`, and `OutputKind.ROUTE`/`ORCHESTRATE`
  removed — the SDK's classifier and orchestrator use `OutputKind.GENERAL` with
  tool-based delegation.
- `CLASSIFIER` and `ORCHESTRATOR` map to `OutputKind.GENERAL` in `AGENT_OUTPUT_KIND`.
- 2 files deleted, 11 files modified.

### SDK type safety

- All agent name fields in `RouteConfig`, `OrchestrateConfig`, `ParallelTask`,
  and `Workflow.run()` now use `AgentName` enum instead of `string`.
- `RouteConfig.fallback` migrated to `AgentName` for consistency.

### Workflow defaults (ADR-018)

- `RouteConfig.routes`, `RouteConfig.fallback`, and `OrchestrateConfig.workers`
  are now optional. When omitted, all registered agents are inferred from `Wire`.
- Added `agentsList` getter to `Wire`.

### Files touched

`src/core/agent/agent_types.ts`, `src/core/agent/output/types.ts`,
`src/core/agent/output/registry.ts`, `src/wire/agents_wire.ts`,
`src/wire/wire.ts`, `src/core/identities/identity_types.ts`,
`src/core/identities/identity_manifest_validator.ts`,
`src/app/sdk/workflow.ts`, `src/app/sdk/index.ts`,
`src/app/sdk/README.md`, `docs/adrs/017-agent-consolidation.md`,
`docs/adrs/018-workflow-defaults.md`, plus 7 test files.

### Test count

628 (was 627). 2 new tests (route/orchestrate without config), 1 removed
(fallback validation no longer applicable).

Scoped session files by `(sessionId, traceId)` so each `Runtime.start()`
writes to its own set of files. Enables concurrent Runtime executions
without file corruption.

### Core changes

- `beginExecution(traceId)` / `endExecution()` added to `History` interface
  (optional methods). `JsonlHistory` opens a per-execution file handle.
- `Runtime.start()` calls `beginExecution(traceId)`; `finishInternal()` calls
  `endExecution()`. Each execution gets its own `history/<sessionId>-<traceId>.jsonl`.
- `FileEventStore` constructor: `(filePath, max?)` → `(baseDir, sessionId)`.
  Derives file path from `event.metadata.traceId` per push.
- `MetricsCollector` tracks `currentTraceId` from `RUNTIME_START` event
  metadata; flushes to `metrics/<sessionId>-<traceId>.jsonl`.
- `Wire` passes `sessionDir/events` + sessionId to `FileEventStore` instead
  of a fixed `.jsonl` path.

### Dead code removal (cross-cutting cleanup)

A separate pass through every core interface removed methods never called
from production code. All removals are backward-incompatible on the
interface level but behavior-preserving — every concrete class retains
its methods where needed (e.g., `FileEventStore.close()` for test cleanup).

| Interface / Class      | Removed                                                                  |
| ---------------------- | ------------------------------------------------------------------------ |
| `EventStore`           | `getAll()`, `getByType()`, `clear()`                                     |
| `History`              | `totalTokens`, `clear()`                                                 |
| `JsonlHistory`         | `delete()`, `filePath`, `clear()`                                        |
| `Context`              | `addAndWindow()`                                                         |
| `Model`                | `providerId`, `tools`, `chatStream`, `countTokens`, `getInfo()`          |
| `EventBus`             | `removeAllListeners()`, `getStore()`                                     |
| `EventHandlerRegistry` | `on(type, EventHandler[])` overload                                      |
| `EventType` enum       | `MODEL_STREAM_CHUNK`                                                     |
| `Runtime`              | `pause()`, `resume()`, `getParsedOutput()`, `getSessionId()` (→ getters) |
| `FileEventStore`       | `buffer`, `max`, `EVENT_STORE_DEFAULT_MAX`                               |
| `RuntimeStateMachine`  | `setPaused()`, `setRunning()`, `isPaused()`                              |

### Files touched

`src/core/runtime/runtime.ts`, `src/core/runtime/state_machine.ts`,
`src/core/runtime/runtime_interfaces.ts`, `src/core/runtime/execution_context.ts`,
`src/core/history/history_interface.ts`, `src/core/context/context.ts`,
`src/core/events/types.ts`, `src/core/events/event_bus_interface.ts`,
`src/core/events/event_store_interface.ts`, `src/core/events/event_handler_registry.ts`,
`src/core/model/model_interface.ts`,
`src/adapters/events/event_store.ts`,
`src/adapters/events/subscribers/metrics_collector_subscriber.ts`,
`src/adapters/history/jsonl_history.ts`,
`src/wire/wire.ts`, plus 20+ test files.

### Test count

598 (was 614 before cleanup). The reduction comes from removing tests
for deleted methods (`getAll`, `getByType`, `clear`, `totalTokens`,
`addAndWindow`, `pause/resume`, `MODEL_STREAM_CHUNK`, etc.).

## Phase 15: Observability (Tracing + Metrics) + orphan-event closure

Two new ports ship on top of the existing bus. Both are
**bus-additive** (ADR-011): zero changes to the bus contract for
existing callers, one optional field added to `EventMetadata`.

### Tracing port

- `src/core/tracing/tracer_interface.ts` — `Tracer` with
  `startSpan`, `endSpan`, `setAttribute`, `addEvent`, `childContext`,
  `getAll`, `flush`. `Span` is a plain object with `name`, `spanId`,
  `traceId`, optional `parentSpanId`, `startTime`, `endTime`,
  `status`, `attributes`, and `events`.
- `src/adapters/tracing/in_memory_tracer.ts` — the only production
  adapter. Keeps spans in a flat array; the tree is reconstructed by
  joining on `traceId` and `parentSpanId`. Flushes to a JSONL file
  on demand (no auto-flush).
- `EventMetadata` gained an optional `parentSpanId` field. The
  bus's `createMetadata` passes it through from `EventContext`. Old
  events and old subscribers are unaffected.
- `Tracer.childContext(span)` returns an `EventContext` shaped for
  `bus.emit()`, so a caller can manually attach a bus event to a
  span without coupling the bus to the tracer.

### Metrics port + cost tracking

- `src/core/metrics/metrics_interface.ts` — `Metrics` with
  `counter`, `histogram`, `snapshot`, `flush`. Both primitives are
  keyed by `name` + `labels` (labels are sorted-key JSON for stable
  identity). Histograms compute count / sum / min / max / avg / p50
  / p95 at snapshot time.
- `src/adapters/metrics/in_memory_metrics.ts` — in-memory registry.
- `src/core/metrics/pricing.ts` — static price table for known model
  IDs. `priceFor(modelId, usage)` returns a `CostBreakdown`. Unknown
  models contribute zero cost (no warning at runtime; the table is
  the only mutable surface).
- `MetricsCollector` (`src/adapters/events/subscribers/metrics_collector_subscriber.ts`)
  replaces the previous `StatsCollector`. It subscribes to
  `RUNTIME_START/STOP`, `AGENT_STEP`, `AGENT_SWITCH`,
  `WORKFLOW_STEP_DONE`, `MODEL_RESPONSE`, `TOOL_COMPLETE`,
  `TOOL_ERROR`. On `RUNTIME_STOP` it writes a summary via the
  `Logger` port (closing the `console.log` inconsistency called out
  in ADR-010) and flushes the full snapshot to
  `logs/session_<id>/metrics.jsonl`.
- `MODEL_RESPONSE` payload gained a `usage` field. `Runtime.executeAgent()`
  passes `response.usage` from the provider. The providers already
  populate `promptTokens` / `completionTokens` / `totalTokens`.

### Orphan-event closure (per ADR-010)

Five events that the enum declared but no code emitted are now
emitted. ADR-010's ownership map reflects the new state.

- `AGENT_ERROR` — `Runtime.executeAgent()` now wraps `agent.execute()`
  in try/catch and emits the error before re-throwing. The error
  propagates to `step()` callers as before.
- `RUNTIME_ERROR` — `Runtime.transitionToErrorAndThrow()` now emits
  the error with the message that the runtime is about to throw.
- `RUNTIME_STATUS` — `Runtime.emitStatusTransition()` now emits it
  alongside the existing `STATE_CHANGE` event. Same call site, no
  new wiring.
- `RUNTIME_PAUSE` and `RUNTIME_RESUME` — new `Runtime.pause()` and
  `Runtime.resume()` methods. New `RuntimeStatus.PAUSED` state with
  `setPaused()` / `setRunning()` on the state machine. The state
  machine asserts valid transitions; `pause()` from non-RUNNING and
  `resume()` from non-PAUSED throw.

`MODEL_ERROR` and `MODEL_STREAM_CHUNK` remain as the only orphan
events. They are low priority (no current consumer; would require
dedicated streaming or error-provider integration).

### CLI: `agent-runtime inspect <sessionId>`

- `src/app/cli/commands/inspect.ts` — reads `events.jsonl` and (if
  present) `metrics.jsonl`, aggregates counts, latencies, tokens,
  and cost, and prints a one-screen summary. Flags: `--events`
  (timeline), `--metrics` (raw snapshot), `--trace <id>` (filter by
  traceId), `--json` (machine-readable), `--events-path` /
  `--metrics-path` (override defaults).
- Backward-compatible with old `events.jsonl` files (the new
  `usage` field defaults to zero in the summary if absent).

### Documentation

- New component docs: `docs/core/tracing.md`, `docs/core/metrics.md`,
  `docs/adapters/in_memory_tracer.adapter.md`,
  `docs/adapters/in_memory_metrics.adapter.md`,
  `docs/adapters/metrics_collector.subscriber.md`,
  `docs/app/cli/inspect.command.md`.
- New ADR: `docs/adrs/011-tracing-and-metrics.md`.
- ADR-010 ownership map and Changelog updated to reflect the
  closure of the 5 orphan events.
- `ROADMAP.md` flipped to ✅ for Phase 15 and added a new learning
  (#005) on the bus-additive observability pattern.

### Test count

607 (was 599 before Phase 15). 8 new tests for 15.1
(`InMemoryTracer` + `parentSpanId` propagation), 11 for 15.2 + 15.2.5
(`InMemoryMetrics`, `pricing`, `MetricsCollector`), 9 for 15.3
(`Runtime` orphan events + state machine `PAUSED` transitions), 7
for 15.4 (inspect CLI). All old tests updated in place for the
`MODEL_RESPONSE.usage` field; no test was deleted.

## Tighten the EventBus contract — drop NOOP_BUS entirely

The previous post-Phase 14 work made the bus optional in three
runtime-layer classes (`Context`, `PlanBuildReviewLoop`,
`HistoryWire`) and shipped a `NOOP_BUS` constant as a default. The
default was a hiding pattern: a test or wire that omitted the bus
would silently swallow every emitted event. The runtime timeline
became a no-op without any warning at the call site.

This session removes the hiding. Every runtime-layer class that
emits events now takes the `EventBus` as a **required** constructor
parameter. There is no `NOOP_BUS` constant anywhere in the
codebase. The principle is captured in ADR-010 as a generalised
rule: _fundamental infrastructure is not optional_.

- `Context.eventBus: EventBus` (was `eventBus?: EventBus`). The
  `if (this.eventBus && ...)` guard in `getWindow` is gone; the
  bus is always present, the emit is unconditional.
- `PlanBuildReviewLoop(runtime, eventBus, maxReviewCycles?)` (was
  `(runtime, maxReviewCycles?, eventBus = NOOP_BUS)`). The `NOOP_BUS`
  constant is deleted; the parameter order changed so the required
  `eventBus` comes before the optional `maxReviewCycles`. The wire
  updated to the new order.
- `HistoryWire(config, sessionId, paths, eventBus)` (was
  `eventBus?: EventBus`).

Test cascade:

- `tests/helpers/index.ts:makeContext(history, eventBus)` — bus
  is required, no default. The 31 call sites across
  `tests/core/runtime/*.test.ts` now pass `makeEventBus()`
  explicitly.
- `tests/core/context/context.test.ts` (4 sites) and
  `context_events.test.ts` updated; the "no bus" test (which
  asserted the loop does not crash without one) is replaced with
  a test that uses a silent `makeEventBus()` — same behaviour
  (loop runs), honest contract (bus is explicit).
- `tests/core/loop/plan_build_review_loop.test.ts` (12 sites) and
  `tests/integration/event_ownership.test.ts` (3 sites) updated
  to the new parameter order.
- `tests/wire/history_wire.test.ts` (3 sites) updated.

The `makeContext` test helper returns a duck-typed object cast to
`Context` with `as unknown as Context` — the duck-typed object
does not declare the private `eventBus` field, and the real
`Context` does. The cast is honest about the gap and is contained
to test infrastructure.

Test count: 567 (unchanged — same number of tests, all updated
in place). Files touched: 3 production, 12 test files, 2 docs
(ADR-010, this CHANGELOG).

## Orphan-event gap closure (post-Phase 14, ~1 session)

Closed the last three orphan events that the enum declared but no
code emitted. After Phase 14, the runtime had three more `EventType`
entries with no emitter: `STATE_CHANGE`, `STATE_SNAPSHOT`, and
`CONTEXT_TRIM`. They are now emitted, handlers are wired, and the
ownership map in ADR-010 documents every type in the enum.

- **STATE_CHANGE** and **STATE_SNAPSHOT** are emitted by the `Runtime`
  via a new private helper `emitStatusTransition()` that captures
  the previous status before mutating the state machine and emits
  only on a real transition. `STATE_SNAPSHOT` carries the full
  `RuntimeState` and fires at three boundaries: after
  `RUNTIME_START`, after `AGENT_SWITCH`, and before `RUNTIME_STOP`.
  Three `setError()` call sites were extracted into a single
  `transitionToErrorAndThrow()` helper so the running→error
  transition is always announced.
- **CONTEXT_TRIM** is emitted by `Context.getWindow()` only when
  the after-tokens are strictly less than the before-tokens. A
  no-op trim (budget large enough) does not emit, so the JSONL is
  not flooded with trivial calls. The `Context` constructor takes
  an optional `EventBus`; existing tests that don't pass a bus
  stay unchanged.
- **ConsoleEventSubscriber** now uses the `Logger` port instead of
  `console.log`. The custom `[HH:MM:SS]` prefix is dropped in
  favor of the logger's standard `[ISO] [LEVEL] [module]` format.
  Same handler for every event type, the `EventBusWire` passes the
  logger through. All 18 subscriber tests were rewritten against
  a mock logger.
- **Wire reordering**: `EventBusWire` is now created before
  `HistoryWire` so the `Context` can be wired with the real bus. The
  `defaultSessionId` option is set on the `EventBusAdapter` so
  events emitted from `Context` (and any other non-Runtime path)
  pick up the session id via the bus default.
- **ADR-010 updated**: added a "Runtime" definition (the runtime
  layer, not the `Runtime` class — includes `Context`) and a
  per-event ownership map covering every entry in the enum. The
  map documents 3 newly-emitted types and 5 still-open orphans
  (RUNTIME_STATUS, RUNTIME_ERROR, RUNTIME_PAUSE, RUNTIME_RESUME,
  AGENT_ERROR) with their declared owners and follow-up paths.

Test count: 550 → 567 (+17). Files touched:
`src/adapters/events/subscribers/console_event_subscriber.ts`,
`src/core/context/context.ts`, `src/core/runtime/runtime.ts`,
`src/wire/event_bus_wire.ts`, `src/wire/history_wire.ts`,
`src/wire/wire.ts`, `docs/adrs/010-event-ownership.md`, plus
`tests/core/runtime/agent_events.test.ts` (rewritten logger tests),
`tests/core/runtime/state_events.test.ts` (new),
`tests/core/context/context_events.test.ts` (new).

## Phase 14 — Agentic loop pipeline (closed, ~2 sessions)

Closed the partial work from earlier in the phase by emitting the
missing `WORKFLOW_*` events and adding the AGENT\_\* events that the
enum declared but no code emitted.

- `Runtime.start()` emits `AGENT_START` (with `agentName`, `task`) after `RUNTIME_START`.
- `Runtime.finish()` and `Runtime.stop()` emit `AGENT_COMPLETE` (with `agentName`, `totalSteps`, `stopReason`) before `RUNTIME_STOP`.
- `Runtime.switchAgent()` captures the previous agent name and emits new `AGENT_SWITCH` (with `from`, `to`, `task`). Closes the silent-transition gap (Learning 003).
- `PlanBuildReviewLoop` takes an optional `EventBus` (3rd constructor param, default no-op) and emits `WORKFLOW_START`, `WORKFLOW_STEP_START`/`DONE` (one pair per stage), `WORKFLOW_COMPLETE`, and `WORKFLOW_ERROR` around its calls to the Runtime. Generates a fresh `workflowId` (`randomUUID()`) per `execute()` and correlates by `sessionId` via `Runtime.getSessionId()` (new public getter).
- `Runtime.getSessionId()` added so the Loop can embed the session id in its `EventContext` for cross-layer correlation.
- `ConsoleEventSubscriber` renders `AGENT_START`/`AGENT_SWITCH`/`AGENT_COMPLETE` and all five `WORKFLOW_*`. `StatsCollector` gains `agentSwitches` and `workflowSteps` counters shown in the final summary.
- ADR-010 written: strict per-layer emission matrix. Runtime owns `RUNTIME_*`, `STATE_*`, `MODEL_*`, `TOOL_*`, `CONTEXT_TRIM`, all 5 `AGENT_*`. Any `Loop` owns `WORKFLOW_*`. Subscribers are pure (read-only).
- `tests/integration/event_ownership.test.ts` pins the matrix end-to-end: monkey-patches `bus.emit` to inspect the JS call stack and asserts the loop never emits non-`WORKFLOW_*` and the Runtime never emits `WORKFLOW_*`. Also asserts the documented emission order (WORKFLOW_START before RUNTIME_START, AGENT_START after RUNTIME_START, WORKFLOW_COMPLETE before RUNTIME_STOP) and that FileEventStore captures every emit (no in-memory vs disk drift).
- `tests/integration/real_ollama.test.ts` opt-in E2E smoke test against a local Ollama + a small model. Skips by default; activated with `E2E_REAL_OLLAMA=1 E2E_OLLAMA_MODEL=<model>`. Trivial task ("reply pong") so any small model passes.
- `docs/workflows/plan_build_review_loop.md` (minimal) + `plan_build_review_loop.reference.md` (long-form event sequence, config, edge cases).
- Learning 003 written: the AGENT_SWITCH gap and why it mattered.
- Test count: 506 → 550 (+44). Files touched: `src/core/events/types.ts`, `src/core/runtime/runtime.ts`, `src/core/loop/plan_build_review_loop.ts`, `src/adapters/events/subscribers/{console,stats}_*.ts`, `src/wire/wire.ts`, plus the new tests/docs/ADR.

## Open (carry-over to next session)

**Library/SDK embeddability — STRATEGY §2.3, second half.** ADR-009 closed the "run from outside the package" half (the CLI is now safe to launch from any directory). The "import as a library" half is still open. To unblock `import { Wire } from 'agent-runtime'` from a third-party project, resolve these blockers in order:

1. **Build story for the `bin`.** `package.json` `bin` points to `./src/index.ts` with a `node --import tsx/esm` shebang. Consumers must install `tsx` to run the CLI globally. Two options:
   - Ship a built `dist/cli.js` and point `bin` there. Requires a working `tsc -p tsconfig.build.json` plus a `prepublishOnly`/`prepare` script.
   - Document the `tsx` peer dependency in `README.md` and add `tsx` to `peerDependencies`.
2. **Add a `prepublishOnly` script** that runs `pnpm build` before publish. Today `prepare` only runs `husky`.
3. **Define an `exports` map** in `package.json`. Today consumers cannot import the package cleanly because every internal module is reached through `@core/...` / `@adapters/...` path aliases. Pick a stable public surface (`Wire`, `Loop`, `RuntimeConfig`, the public types) and expose it under `agent-runtime`.
4. **Document the public API.** JSDoc on the exposed surface, a `docs/api/` section, and a `MIGRATION.md` for breaking changes. The current hexagon makes it cheap to mark internals (`@internal` JSDoc tag or a sub-path like `agent-runtime/internal/...`).
5. **Adopt semver discipline.** Pick a `0.x` or `1.x` starting point, write a `CHANGELOG.md` policy (Keep a Changelog is already in use), and decide a deprecation window. The "stay GitHub-only vs publish to npm" question in STRATEGY's open questions can be answered alongside this.

A reasonable next-session scope: items 1 + 3 + 4 in one sitting, with item 2 as a one-liner and item 5 deferred to the first publish.

## Phase 19 — Runtime paths separation (~1 session)

- `RuntimePaths` port in `@core/paths/runtime_paths_interface.ts`: separates "runtime home" (package assets) from "project target" (`process.cwd()`, the agent's exploration target).
- `FilePaths` adapter with `findUp` from `import.meta.dirname`, env-var overrides (`AGENT_RUNTIME_HOME`, `AGENT_RUNTIME_CONFIG`, `AGENT_RUNTIME_SESSIONS_DIR`, `AGENT_RUNTIME_LOGS_DIR`), and XDG fallback (`~/.local/share/agent-runtime/`) when the runtime-home path is not writable.
- `Wire` is the composition root that owns the `FilePaths` instance and propagates it to `SessionWire`, `IdentitiesWire`, `HistoryWire`, and `DefaultConfigService`.
- `Config` internal-path fields (`identitiesDir`, `sessionsDir`, `historyPath`, `logsDir`) are now computed from `RuntimePaths` and always win over `config.json`. The user can no longer pin identities from `config.json`; override is via env var or `FilePaths` constructor.
- `process.loadEnvFile(paths.envFile)` replaces the cwd-based `.env` lookup.
- `config.json` and `config.example.json` cleaned of `sessionsDir` (no longer user-configurable via JSON).
- 19 new tests in `tests/core/paths/`, `tests/adapters/paths/`, and `tests/integration/cross_project.test.ts` (the last pins the contract: `chdir` to a foreign tmpdir, instantiate `Wire`, assert that the foreign dir stays empty and `runtimeHome` is the package repo).
- ADR-009 accepted.
- STRATEGY §2.3 status updated: the "run from outside the package" half of the gap is closed; the "import as a library" half is still open.

## Phase 17 — Plan step complexity (~1 session)

- `complexity: 'low' | 'medium' | 'high'` added to every `PlanOutput.steps` element
- PLANNER system prompt now instructs per-step complexity evaluation
- `PlanOutputStrategy` JSON template updated; test coverage on every plan fixture
- ADR-008 accepted (known gap: `validate()` does not yet enforce the field)

## Phase 16 — Identity system (~2 sessions)

- IdentityRegistry interface (core, zero deps) + FileIdentityRegistry adapter
- 2 tools: `assume_identity` + `load_identity_section`
- 3 seed identities: senior-debugger, system-architect, security-reviewer
- 22 integration tests + 4 wire tests
- ADR-006 accepted

## Phase 13 — Deterministic output (~2 sessions)

- Strategy pattern replaces switches for output handling
- `outputKind: OutputKind` mandatory on Agent
- `OutputParser` replaced by module-level `parseOutput()` function
- `handleStepResult()` encapsulates step result decision logic
- `determineStopReason()` removed — model finishReason no longer mapped
- ADR-007 accepted

## Phase 14 — Agentic loop pipeline (partial, ~2 sessions)

- `PlanBuildReviewLoop` as `Loop` implementation (Planner→Builder→Reviewer)
- `Runtime.switchAgent(agentName, task)` — changes active agent without resetting state
- `Runtime.getParsedOutput()` — exposes last parsed output
- Agent name in `AGENT_STEP` and `RUNTIME_START` event payloads
- Pipeline enabled by default in CLI

## Phase 12 — Tool contract fixes (~1 session)

- `Tool` interface minimal — only `execute(args, toolCallId, signal?)`
- `validate` renamed to `parse` (semantic correctness)
- Each tool runs its own `parse → safe → run` pipeline internally
- `BashTool.run` uses `AbortSignal.any([AbortSignal.timeout(timeout_ms), signal])`
- ADR-005 accepted

## Phase 11 — Tool safety guardrails (~1 session)

- `safe()` added to Tool interface
- `patterns.ts` with DESTRUCTIVE_BASH, SENSITIVE_FILE, BLOCKED_SYSTEM_PREFIXES
- Hook in Runtime to call `safe()` before tool execution

## Phase 10 — ConfigService (~1 session)

- Config interface + DefaultConfigService
- JSON file + env vars + defaults
- ConfigService injected via constructors

## Phase 9 — Component Docs (~1 session)

- `docs/core/` (13 files) + `docs/adapters/` (5 files)
- component-docs skill for documentation generation

## Phase 8 — Runtime + StateMachine (~3 sessions)

- RuntimeStateMachine: idle→running→error with metrics
- ExecutionContext: immutable per-execution context (traceId, sessionId, abortSignal)
- Graceful shutdown: `Runtime.stop()` + `AbortController.cancel()` (ADR-001)
- Session isolation: UUID/timestamp per execution
- StateStore removed (YAGNI — 0 uses in Runtime)

## Phase 7 — Agent and Execution Loop (~2 sessions)

- Agent interface + SimpleAgent implementation
- AgentName, System, Description enums (Planner, Builder, Explorer, General, Reviewer)
- Tools scoped per agent (removed tools dependency from Runtime)

## Phase 6 — EventBus (~1-2 sessions)

- EventBusAdapter + FileEventStore + EventHandlerRegistry
- ConsoleEventSubscriber + StatsCollector subscriber
- Simplified: removed middleware (YAGNI)

## Phase 5 — History and Context Management (~1-2 sessions)

- JsonlHistory (persistent JSONL storage)
- ContextManager with sliding window strategy
- `removeOrphanedToolMessages()` fix (Learning 002)

## Phase 3b — OpenAI-compatible Provider (~2 sessions)

- 4 adapters: message, tool, model, provider
- SSE streaming, native fetch
- 37 tests

## Phase 4 — Tool system (~2-3 sessions)

- Tool interface: validate + safe + execute
- System tools: BashTool, ReadFileTool, WriteFileTool, ListDirTool, GrepTool
- GrepTool with recursive directory walk and guardrails
- WriteFileTool protects system paths and sensitive files

## Earlier phases (0–3)

- Phase 0: Scaffolding — TypeScript, oxlint, oxfmt, tsx, pnpm, tsconfig
- Phase 1: Base types — Message, Role, ToolCall, ToolResult, Model, Provider
- Phase 2: Logger — ConsoleLogger, JsonlLogger
- Phase 3: Ollama provider — Provider interface, OllamaProvider, OllamaModel

---

_For design decisions see `docs/adrs/`. For gotchas see `docs/learnings/`._
