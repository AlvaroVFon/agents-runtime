# Agent Runtime — Roadmap

Agent runtime built from scratch in TypeScript/Node.js to learn the
fundamentals of Agent Engineering.

```
Estimated total duration: ~25-27 development sessions
Current state: 🟢 Phase 13 complete — Next: Phase 14
```

## Stack

| Layer    | Technology                                  |
| -------- | ------------------------------------------- |
| Language | TypeScript 6.x (strict mode)                |
| Runtime  | Node.js 26+                                 |
| Models   | Ollama, OpenAI-compatible (OpenCode Go/Zen) |
| Testing  | Node test runner + native assert            |
| Build    | tsc (tsconfig.build.json)                   |
| Linting  | oxlint                                      |
| Format   | oxfmt                                       |

## Project phases

| #   | Phase                              | Sessions | Dependencies | State |
| --- | ---------------------------------- | -------- | ------------ | ----- |
| 0   | Scaffolding and toolchain          | ~1       | —            | ✅    |
| 1   | Base type system                   | ~1-2     | 0            | ✅    |
| 2   | Logger and utilities               | ~1       | 1            | ✅    |
| 3   | Model Provider (Ollama)            | ~2       | 1, 2         | ✅    |
| 3b  | Model Provider (OpenAI-compatible) | ~2       | 1, 2, 3      | ✅    |
| 4   | Tool system                        | ~2-3     | 1, 2         | ✅    |
| 5   | History and Context Management     | ~1-2     | 1, 2, 3      | ✅    |
| 6   | EventBus                           | ~1-2     | 1            | ✅    |
| 7   | Agent and Execution Loop           | ~2       | 3, 4, 5, 6   | ✅    |
| 8   | Runtime + StateMachine             | ~3       | 6, 7         | ✅    |
| 9   | Component Docs                     | ~1       | 8            | ✅    |
| 10  | ConfigService                      | ~1       | 8            | ✅    |
| 11  | Tool safety guardrails             | ~1       | 4            | ✅    |
| 12  | Tool contract fixes                | ~1       | 4, 8         | ✅    |
| 13  | Deterministic agent output         | ~2       | 7, 8, 11     | ⬜    |
| 14  | Agentic loop pipeline              | ~2       | 13           | ⬜    |
| 15  | Observability (Tracing + Metrics)  | ~1-2     | 14           | ⬜    |
| 16  | Identity system (patterns)         | ~2       | 4, 12        | ✅    |
| 17  | Tool result cache                  | ~1       | 4, 8, 12     | ⬜    |
| 18  | Session management                 | ~2       | 8, 12        | ⬜    |

**Total estimate**: ~25-27 sessions (~16 complete, ~9-11 pending)

### Recommended execution order

```
13 → 14 → 15
        │
        ├── 17 (cache, supports long runs)
        │
        └── 18 (session management, resolves Learning 001)
```

Phases 13, 14, 15 form a chain (deterministic output → pipeline → observability).
17 and 18 are **parallelizable** after 13 — they don't depend on 14 or 15.

## Target architecture

```
┌──────────────────────────────────────────────────────────────┐
│                         RUNTIME                              │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ AGENT   │  │ MODEL    │  │ TOOL     │  │ STATE        │  │
│  │         │  │          │  │ REGISTRY │  │ MANAGER      │  │
│  └────┬────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │             │             │               │           │
│       │             │        ┌────┴──────┐        │           │
│       │             │        │ RESULT    │        │           │
│       │             │        │ CACHE     │        │           │
│       │             │        └────┬──────┘        │           │
│  ┌────┴─────────────┴─────────────┴───────────────┴────────┐ │
│  │                     EVENTBUS                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│       │                                                      │
│  ┌────┴──────────────────────────────────────────────────┐   │
│  │             OBSERVABILITY (Tracing + Metrics)          │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
        │
        │ tools
┌───────┴───────────────────────────────────────────────────────┐
│  SYSTEM TOOLS               │  IDENTITY SYSTEM                │
│  Bash, Read, Write,         │  identities/ — reasoning library │
│  ListDir, Grep              │  assume_identity + load_section  │
└─────────────────────────────┴─────────────────────────────────┘
```

## System components

| Component           | Phase | Responsibility                                                                 | State |
| ------------------- | ----- | ------------------------------------------------------------------------------ | ----- |
| Agent               | 7     | Agent loop: execute(messages → response), system prompt prepend                | ✅    |
| Runtime             | 8     | Lifecycle orchestration, manual step, events, tool execution                   | ✅    |
| Model (Ollama)      | 3     | LLM abstraction via Ollama (chat/stream, tool calling)                         | ✅    |
| Model (OpenAI)      | 3b    | LLM abstraction via OpenAI-compatible API (chat/stream, tool calling)          | ✅    |
| Tool                | 4     | Atomic capability unit with validate() + safe() + execute()                    | ✅    |
| ToolRegistry        | 4     | Registration, lookup, schema generation for LLMs                               | ✅    |
| History             | 5     | Message history (persistent JSONL)                                             | ✅    |
| ContextManager      | 5     | Context window management (sliding window)                                     | ✅    |
| EventBus            | 6     | EventBusAdapter + FileEventStore + subscribers (Console, StatsCollector)       | ✅    |
| RuntimeStateMachine | 8     | State machine: idle→running→error, metrics accumulation                        | ✅    |
| ExecutionContext    | 8     | Immutable per-execution context (traceId, sessionId, abortSignal)              | ✅    |
| System Tools        | 4     | BashTool, ReadFileTool, WriteFileTool, ListDirTool, GrepTool                   | ✅    |
| AgentName/System    | 7     | Enums for predefined agents (Planner, Builder, Explorer, General, Reviewer)    | ✅    |
| ConfigService       | 10    | Config interface + DefaultConfigService (JSON + env + defaults)                | ✅    |
| Component Docs      | 9     | docs/core/ + docs/adapters/ (13 core + 5 adapters), component-docs skill       | ✅    |
| Guardrails          | 11    | safe() in Tool interface, patterns.ts blocklists, hook in Runtime              | ✅    |
| Tool (fixed)        | 12    | execute(args, signal?) — minimal interface, self-contained tools, abortSignal  | ✅    |
| OutputParser        | 13    | PlanOutput, ReviewOutput types. System prompt forces JSON. Parser validates.   | ✅    |
| ReviewLoop          | 14    | Reusable agentic pipeline as first-class citizen. WORKFLOW\_\* events emitted. | ⬜    |
| Tracer              | 15    | Span creation and export (OTLP-compatible)                                     | ⬜    |
| MetricsRegistry     | 15    | Operational counters and histograms                                            | ⬜    |
| PatternLibrary      | 16    | Library of reasoning profiles (Identities). See ADR-006                        | ✅    |
| ConsultPatternsTool | 16    | Tools: assume_identity + load_identity_section. See ADR-006                    | ✅    |
| ResultCache         | 17    | Cache of read-only tools. Invalidation on writes. See ADR-003                  | ⬜    |
| RuntimeFactory      | 18    | Lightweight Runtimes per execution. Resolves Learning 001                      | ⬜    |

## Key dependencies

```
0-12 + 16 complete
        │
        ├── 11 (Guardrails) ✅
        │
        └── 12 (Tool contract fixes)
                │
                ├── 13 (Deterministic output) ──→ 14 (Pipeline) ──→ 15 (Observability)
                │
                ├── 16 (Identity system) ✅
                ├── 17 (Tool result cache)
                └── 18 (Session management)
```

## Progress

```
Phase 0  [██████████] 100% — TypeScript, oxlint, oxfmt, tsx, pnpm, tsconfig
Phase 1  [██████████] 100% — Message, Role, ToolCall, ToolResult, Model types, Provider interface
Phase 2  [██████████] 100% — ConsoleLogger, JsonlLogger
Phase 3  [██████████] 100% — Provider interface, OllamaProvider, OllamaModel, adapters
Phase 3b [██████████] 100% — OpenAI-compatible provider (OpenCode Go/Zen, OpenAI, OpenRouter)
Phase 4  [██████████] 100% — Tool interface, validate+safe+execute, BashTool, Read/Write/ListDir/Grep
Phase 5  [██████████] 100% — History, JsonlHistory, ContextManager, SlidingWindow
Phase 6  [██████████] 100% — EventBusAdapter, FileEventStore, EventHandlerRegistry, subscribers
Phase 7  [██████████] 100% — Agent interface, SimpleAgent, AgentName/System/Description enums
Phase 8  [██████████] 100% — RuntimeStateMachine, ExecutionContext, AbortSignal propagation
Phase 9  [██████████] 100% — docs/core/ + docs/adapters/ (13 core + 5 adapters), component-docs skill
Phase 10 [██████████] 100% — ConfigService (JSON file + env vars + defaults)
Phase 11 [██████████] 100% — Guardrails: safe() in Tool interface, patterns.ts blocklists, hook in Runtime
Phase 12 [██████████] 100% — Tool contract fixes: minimal interface (execute-only), self-contained tools, abortSignal propagation, AbortSignal.any in BashTool
Phase 13 [██████████] 100% — Deterministic agent output (PlanOutput, ReviewOutput types)
Phase 14 [██████░░░░]  60% — Agentic loop pipeline (PlanBuildReviewLoop, switchAgent, WORKFLOW_* events)
Phase 15 [░░░░░░░░░░]   0% — Observability (Tracer, MetricsRegistry) — after pipeline
Phase 16 [██████████] 100% — Identity system (Identities: PatternLibrary + ConsultPatternsTool) — see ADR-006 (ADR-004 superseded)
Phase 17 [░░░░░░░░░░]   0% — Tool result cache (read-only tools, invalidation) — see ADR-003
Phase 18 [░░░░░░░░░░]   0% — Session management (RuntimeFactory, concurrency) — resolves Learning 001
```

## ADRs

| ADR     | Title                                                  | Status            |
| ------- | ------------------------------------------------------ | ----------------- |
| ADR-001 | Graceful Shutdown — Fire & Forget                      | Accepted          |
| ADR-002 | Provider Adapters Use Official SDKs                    | Accepted          |
| ADR-003 | Tool Result Cache for Read-Only Tools                  | Proposed          |
| ADR-004 | Identity System — Reasoning Pattern Library            | Superseded by 006 |
| ADR-005 | Tool Contract — Minimal Interface, Self-Contained Tool | Accepted          |
| ADR-006 | Identities — Swappable Reasoning Profiles              | Accepted          |
| ADR-007 | Output Strategy — Polymorphic Validation via Strategy  | Accepted          |

## Learnings

| Learning | Topic                                                         |
| -------- | ------------------------------------------------------------- |
| 001      | Runtime is not thread-safe for concurrent execution           |
| 002      | Context trimming breaks tool/assistant message pair integrity |

## Next session pending

| Priority | Task                                | Detail                                                                        |
| -------- | ----------------------------------- | ----------------------------------------------------------------------------- |
| 1        | **Phase 14: Agentic loop pipeline** | ReviewLoop as first-class citizen. WORKFLOW\_\* events emitted.               |
| 2        | **Real E2E test**                   | `pnpm start` with local Ollama, validate the full Plan→Build→Review pipeline. |

_Next step: Phase 14 (agentic loop pipeline). Phase 16 complete._

## Open investigations

| Topic                         | Detail                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **ContextManager strategies** | Evaluate sliding window, hybrid summary (periodic summarization), relevance-based, role-aware. Design an evolvable context management phase. |
| **Identity system evolution** | Option B (automatic injection into system prompt) and Option C (pipeline step). See ADR-006 — evolution path.                                |
| **Cache evolution**           | Checkpointing + resume for recovery in long runs. LLM response cache for testing/replay. See ADR-003 — evolution path.                       |

## Phase detail

### Phase 12 (complete) — Tool contract fixes

**Final decision**: the `Tool` interface is minimal — it only exposes `execute(args, toolCallId, signal?)`. `parse` and `safe` live in the concrete class (public for testing, but outside the interface contract). The runtime is a dumb orchestrator; each tool runs its own pipeline internally.

Differences from the original ROADMAP proposal:

- Interface without a generic `TArgs` (TArgs lives in the concrete class).
- `validate` renamed to `parse` — looking at the signature (`Record<string, unknown> → TArgs`) it's parsing, not semantic validation.
- Local variables in `execute` follow the same pattern: `parse()` → `parsed`, `safe()` → `safe` (self-explanatory, no `safetyCheck` or similar).

**Files touched:**

- `src/core/tool/tool.ts` — minimal interface
- `src/core/tool/tool_registry.ts`, `src/core/provider/provider.interface.ts` — adaptation to the non-generic Tool
- `src/core/runtime/runtime.ts:executeTools` — passes `abortSignal`, does not orchestrate `validate`/`safe`
- 5 system tools — extracted private `run`, combine `parse → safe → run` internally
- `BashTool.run` — `AbortSignal.any([AbortSignal.timeout(timeout_ms), signal])`
- 5 test files + `step_tools.test.ts` (test for `runtime.cancel()` propagating the signal)
- `docs/core/tool.md` + `.opencode/skills/tool-pattern/SKILL.md` — reflect the new contract

### Phase 13 — Deterministic output (~2 sessions) ✅

**Final design**: the output system uses a **Strategy pattern** with `OutputStrategy` interface. Each `OutputKind` (PLAN, REVIEW, GENERAL) has a concrete strategy that owns its validation rules and JSON format template. The runtime delegates output handling to `handleStepResult()` — no inline parsing logic in `step()`.

Key decisions:

- `outputKind: OutputKind` is **mandatory** on `Agent` — no undefined, no unstructured agents. `GeneralOutput` (summary + optional keyFindings) covers free-form responses.
- `OutputKind` enum lives in `agent.types.ts` alongside `AgentName`, with `AGENT_OUTPUT_KIND: Record<AgentName, OutputKind>` mapping.
- `OutputParser` replaced by module-level `parseOutput()` function (no static class). Feedback messages extracted to constants for readability.
- `getOutputFormatInstructions()` and `AGENT_OUTPUT_KINDS` removed from `agent_output.types.ts` — that file now contains only data interfaces and `ParseResult`.
- `Runtime.determineStopReason()` removed — model `finishReason` is no longer mapped; all responses go through structured output parsing.
- `Runtime.handleStepResult()` encapsulates the entire step result decision: max iterations guard, tool execution, or structured output parsing with retry.

See ADR-007 for the full decision.

**Files created:**

- `src/core/agent/agent_output.types.ts` — output types + mapping + format instructions
- `src/core/agent/output_parser.ts` — JSON extraction, validation, feedback
- `src/core/agent/system_prompt.types.ts` — `SystemPromptSection`
- `src/core/agent/system_prompt.builder.ts` — composable builder
- `src/core/agent/output_strategy.interface.ts` — `OutputStrategy` contract
- `src/core/agent/output_strategies.ts` — concrete strategies + registry
- `tests/core/agent/output_parser.test.ts` — 25 tests (parse, validate, edge cases, builder)

**Files modified:**

- `src/core/agent/agent.interface.ts`, `src/core/agent/agent.types.ts`
- `src/core/agent/agent_output.types.ts`
- `src/core/runtime/runtime.ts`
- `src/wire/agents.wire.ts`, `src/adapters/agents/simple_agent.adapter.ts`
- `tests/helpers/index.ts`, `tests/adapters/agents/simple_agent.adapter.test.ts`, `tests/core/runtime/step_resolution.test.ts`, `tests/core/runtime/runtime.class.test.ts`, `tests/core/agent/agents.registry.test.ts`, `tests/core/runtime/step_execution.test.ts`, `tests/core/runtime/step_tools.test.ts`, `tests/core/agent/output_parser.test.ts`, `tests/core/runtime/runtime_events.test.ts`
- `docs/core/agent.md`, `docs/core/runtime.md`
- `docs/adrs/007-output-strategy.md`

### Phase 14 — Agentic loop pipeline (60% complete)

**Decision**: `PlanBuildReviewLoop` is a `Loop` implementation that orchestrates a 3-stage plan→build→review pipeline. It uses `Runtime.switchAgent()` to change the active agent mid-run without resetting history, so the full conversation context is preserved across stages. Agent names are included in event payloads (`AGENT_STEP`, `RUNTIME_START`) and displayed by `ConsoleEventSubscriber`.

- `PlanBuildReviewLoop` — Planner (creates plan), Builder (implements), Reviewer (approves/rejects)
- Approval loop: if reviewer rejects, builder retries with feedback (up to `maxReviewCycles`, default 3)
- `Runtime.switchAgent(agentName, task)` — changes active agent without resetting state
- `Runtime.getParsedOutput()` — exposes the last parsed output as raw string
- Agent name in `AGENT_STEP` and `RUNTIME_START` event payloads
- Pipeline enabled by default in CLI (`PIPELINE=false` to disable)

**Remaining for Phase 14:**

- `WORKFLOW_*` events emitted during pipeline stages
- Reusable pipeline for other workflows beyond plan→build→review

### Phase 15 — Observability (~1-2 sessions)

- **Tracer** — OpenTelemetry-style spans, export to JSONL
- **MetricsRegistry** — operational counters and histograms
- Integration via EventBus subscribers (no runtime changes)
- `StatsCollector` already exists as seed

### Phase 16 — Identity system (~2 sessions)

A library of consultable reasoning patterns. **See ADR-006 for the full design.**

- `IdentityRegistry` interface (core, zero deps)
- `FileIdentityRegistry` adapter (reads `identities/<name>/identity.json` + sections)
- Two tools: `assume_identity` + `load_identity_section` — the agent assumes a profile and dives into specific sections on demand
- `identities/` directory with seed: debugging, architecture, security
- Project differentiator: REASONING patterns, not knowledge patterns

### Phase 17 — Tool result cache (~1 session)

Cache results of read-only tools for long runs. **See ADR-003 for the full design.**

- `ResultCache<T>` interface + `InMemoryResultCache` adapter
- Integration in `runtime.ts:executeTools` — check before execute
- `cacheable: boolean` property on `Tool` (default false; ReadFile, ListDir, Grep = true)
- Invalidation: write tools clear the cache
- Config: `enableToolCache`, `cacheTtlMs`

### Phase 18 — Session management (~2 sessions)

Resolves Learning 001 — Runtime is not thread-safe for concurrency.

- `RuntimeFactory` — creates lightweight Runtimes per execution
- Each Runtime has its own history + contextManager + executionContext
- Shared infrastructure: providers, tools, eventBus (singletons)
- Enables `Promise.all(agents.map(a => loop.execute(...)))` without state corruption

## Completed in recent sessions

| Task                                  | Session                                                                                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 13: Output Strategy Pattern** | Strategy pattern replaces switches. outputKind mandatory. OutputParser → module function. handleStepResult delegates. determineStopReason removed. ADR-007. See docs/adrs/007-output-strategy.md.       |
| **OutputParser refactor**             | Static class removed, feedback messages extracted to constants, cyclomatic complexity reduced with isJsonObject guard.                                                                                  |
| **Phase 14: Pipeline loop**           | PlanBuildReviewLoop (Planner→Builder→Reviewer with approval loop). Runtime.switchAgent() + getParsedOutput(). Agent name in events and console logs.                                                    |
| **Phase 16: Identities**              | IdentityRegistry + FileIdentityRegistry. 2 tools: assume_identity + load_identity_section. 3 seeds (senior-debugger, system-architect, security-reviewer). ADR-006. 22 integration tests + 4 wire tests |
| **Tool contract fixes**               | Minimal interface (execute-only), self-contained tools, abortSignal propagated, AbortSignal.any in BashTool, rename `validate`→`parse`                                                                  |
| **ConfigService injection refactor**  | ConfigService injected via constructors, `configure()` method added                                                                                                                                     |
| **GrepTool**                          | GrepTool with recursive directory walk and guardrails                                                                                                                                                   |
| **Guardrail patterns extracted**      | `patterns.ts` with DESTRUCTIVE_BASH, SENSITIVE_FILE, BLOCKED_SYSTEM_PREFIXES                                                                                                                            |
| **WriteFileTool protected paths**     | WriteFileTool protects system paths and sensitive files                                                                                                                                                 |
| **Tools scoped per agent**            | Removed tools dependency from Runtime, tools scoped per agent                                                                                                                                           |
| **Wire split into sub-wires**         | `Wire` god class split into ProvidersWire, ToolsWire, AgentsWire, EventBusWire, etc.                                                                                                                    |
| **Context trim fix**                  | `removeOrphanedToolMessages()` — fix for orphaned tool messages (Learning 002)                                                                                                                          |
| **Events directory fix**              | `sessions/events/` is created before the write stream                                                                                                                                                   |
| **StatsCollector subscriber**         | Subscriber that accumulates event metrics                                                                                                                                                               |
| **Docs restructured**                 | docs/ reorganized into `docs/core/` and `docs/adapters/`                                                                                                                                                |
| **Phase 11: Guardrails**              | safe() in Tool interface, BashTool blocklist, hook in Runtime                                                                                                                                           |
| **Phase 10: ConfigService**           | Config interface, DefaultConfigService with JSON file + env vars + defaults                                                                                                                             |
| **Phase 9: Component Docs**           | docs/core/ (13 files) + docs/adapters/ (5 files) + component-docs skill                                                                                                                                 |
| **StateStore removed**                | Interface + adapter + tests — 0 uses in Runtime, YAGNI                                                                                                                                                  |
| **Graceful shutdown**                 | `Runtime.stop()` + `AbortController.cancel()` (ADR-001)                                                                                                                                                 |
| **Session isolation**                 | UUID/timestamp per execution, `sessions/<id>_history.jsonl` and `_events.jsonl`                                                                                                                         |
| **Phase 3b: OpenAI Provider**         | 4 adapters (message, tool, model, provider). SSE streaming, native fetch. 37 tests                                                                                                                      |
| **EventBus simplified**               | ConsoleEventSubscriber, FileEventStore unified, removed middleware (YAGNI)                                                                                                                              |

---

_Design decisions are documented in `docs/adrs/`. Gotchas and discoveries in `docs/learnings/`. Application-layer planning (what to build on top of the core) lives in [`docs/STRATEGY.md`](docs/STRATEGY.md)._
