# Agent Runtime — Roadmap

Agent runtime built from scratch in TypeScript/Node.js to learn the fundamentals of Agent Engineering.

**State**: Phases 13, 14, 15, 16, 17, 19 complete; Phase 18 (partial — stable sessionId + unified sessionsDir root) complete | **Estimate**: ~25-27 sessions

## Stack

TypeScript 6.x (strict) · Node.js 26+ · Ollama/OpenAI-compatible · Node test runner + native assert · tsc · oxlint/oxfmt

## Phases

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
| 13  | Deterministic agent output         | ~2       | 7, 8, 11     | ✅    |
| 14  | Agentic loop pipeline              | ~2       | 13           | ✅    |
| 15  | Observability (Tracing + Metrics)  | ~1-2     | 14           | ✅    |
| 16  | Identity system (patterns)         | ~2       | 4, 12        | ✅    |
| 17  | Plan step complexity               | ~1       | 13           | ✅    |
| 18  | Session management                 | ~2       | 8, 12        | ⬜    |
| 19  | Runtime paths separation           | ~1       | 8, 10, 16    | ✅    |

**Order**: 13 → 14 → 15 (chain). 18 parallelizable after 13.

## Components

| Component           | Responsibility                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| Agent               | Agent loop: execute(messages → response), system prompt prepend                                        |
| Runtime             | Lifecycle orchestration, manual step, events, tool execution                                           |
| Model (Ollama)      | LLM abstraction via Ollama (chat/stream, tool calling)                                                 |
| Model (OpenAI)      | LLM abstraction via OpenAI-compatible API (chat/stream, tool calling)                                  |
| Tool                | Atomic capability unit with validate() + safe() + execute()                                            |
| ToolRegistry        | Registration, lookup, schema generation for LLMs                                                       |
| History             | Message history (persistent JSONL)                                                                     |
| ContextManager      | Context window management (sliding window)                                                             |
| EventBus            | EventBusAdapter + FileEventStore + subscribers (Console, MetricsCollector)                             |
| Tracer              | Tracer port + InMemoryTracer (hierarchical spans, JSONL export). Optional correlation for bus events.  |
| Metrics             | Metrics port + InMemoryMetrics + pricing table. Counters and histograms keyed by name + labels.        |
| RuntimeStateMachine | State machine: idle→running→paused→error, metrics accumulation                                         |
| ExecutionContext    | Immutable per-execution context (traceId, sessionId, abortSignal)                                      |
| System Tools        | BashTool, ReadFileTool, WriteFileTool, ListDirTool, GrepTool                                           |
| ConfigService       | Config interface + DefaultConfigService (JSON + env + defaults)                                        |
| Guardrails          | safe() in Tool interface, patterns.ts blocklists, hook in Runtime                                      |
| OutputParser        | PlanOutput, ReviewOutput types. System prompt forces JSON. Parser validates.                           |
| PatternLibrary      | Library of reasoning profiles (Identities). See ADR-006                                                |
| RuntimePaths        | Separates "package home" (config, identities, sessions, logs) from "project target" (cwd). See ADR-009 |

## ADRs

- ADR-001: Graceful Shutdown — Fire & Forget (Accepted)
- ADR-002: Provider Adapters Use Official SDKs (Accepted)
- ADR-003: Tool Result Cache for Read-Only Tools (Proposed)
- ADR-005: Tool Contract — Minimal Interface, Self-Contained Tool (Accepted)
- ADR-006: Identities — Swappable Reasoning Profiles (Accepted)
- ADR-007: Output Strategy — Polymorphic Validation via Strategy (Accepted)
- ADR-009: Runtime Home and Project Target — Separated Path Resolution (Accepted)
- ADR-010: Event Ownership — Strict Per-Layer Emission Matrix (Accepted)
- ADR-011: Tracing and Metrics — Bus-Addons, Not Bus-Replacements (Accepted)
- ADR-012: Stable sessionId and unified sessionsDir root (Accepted)
- ADR-013: Agent Result — Hide parse complexity from Runtime (Accepted)

## Learnings

- 001: Runtime is not thread-safe for concurrent execution
- 002: Context trimming breaks tool/assistant message pair integrity
- 003: Runtime emitted events but agent transitions were invisible — AGENT_SWITCH was missing
- 004: The "Runtime" owner in the event matrix is a layer, not a class — Context emits CONTEXT_TRIM under it
- 005: Observability is bus-additive. Adding `parentSpanId` to `EventMetadata` (one optional field) and wiring two ports (`Tracer`, `Metrics`) is enough for tracing, metrics, and cost tracking — no bus rewrite.
- 006: `ExecutionContext.reset()` rotating `sessionId` per `start()` is a foot-gun — it broke the correlation between the wire-level session and the per-stage events. The fix is to keep `sessionId` readonly and use `traceId` as the per-stage identifier. See ADR-012.

## Next

| Priority | Task                                                              | Detail                                                                                                                   |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1        | **Phase 18 (continued): Session management — caller's sessionId** | Accept an optional `sessionId` in `WireConfig` (default: generate). `Wire.replaySession(id)` factory. See STRATEGY §1.5. |

## Investigations

- **ContextManager strategies**: evaluate sliding window, hybrid summary, relevance-based, role-aware
- **Identity system evolution**: auto-inject into system prompt or pipeline step (ADR-006)
- **Cache evolution**: checkpointing + resume, LLM response cache (ADR-003)
- **Library/SDK embeddability (STRATEGY §2.3 second half)**: ADR-009 closed the "run from outside the package" half. The "import as a library" half is open. See "Open (carry-over)" in `CHANGELOG.md` for the concrete blockers.
- **Open orphan events** (per ADR-010 ownership map): `MODEL_ERROR` and `MODEL_STREAM_CHUNK` are the only remaining orphans. Both are low-priority (no current consumer; would require dedicated error/streams providers).
- **OTel exporter for the `Tracer` port**: the current `InMemoryTracer` is sufficient for a CLI-driven workflow. A future `OtelTracer` adapter could plug an OTel SDK into the same port without changing call sites. Worth doing if a UI or external observability backend is added.

## History

| Task                                | Phase        |
| ----------------------------------- | ------------ |
| Stable sessionId + sessionsDir root | 18 (partial) |
| Observability (Tracing + Metrics)   | 15           |
| Plan step complexity                | 17           |
| Runtime paths separation            | 19           |
| Identity system (PatternLibrary)    | 16           |
| Output Strategy Pattern             | 13           |
| Agentic loop pipeline               | 14           |
| Tool contract fixes                 | 12           |
| Guardrails                          | 11           |
| ConfigService injection             | 10           |
| Component Docs                      | 9            |
| Runtime + StateMachine              | 8            |
| Agent and Execution Loop            | 7            |
| EventBus                            | 6            |
| History and Context Management      | 5            |
| Tool system                         | 4            |
| OpenAI-compatible Provider          | 3b           |
| Model Provider (Ollama)             | 3            |

---

_Design decisions: `docs/adrs/` · Learnings: `docs/learnings/` · Strategy: `docs/STRATEGY.md` · History: `CHANGELOG.md`_
