# Agent Runtime — Roadmap

Agent runtime built from scratch in TypeScript/Node.js to learn the fundamentals of Agent Engineering.

**State**: Phases 0-19 complete | **Estimate**: ~25-27 sessions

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
| 18  | Session management                 | ~2       | 8, 12        | ✅    |
| 19  | Runtime paths separation           | ~1       | 8, 10, 16    | ✅    |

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
| IdentityContext     | Runtime identity stack with dynamic system prompt injection. See ADR-015                               |

## ADRs

- ADR-001: Graceful Shutdown — Fire & Forget (Accepted)
- ADR-002: Provider Adapters Use Official SDKs (Accepted)
- ADR-003: Tool Result Cache for Read-Only Tools (Proposed)
- ADR-005: Tool Contract — Minimal Interface, Self-Contained Tool (Accepted)
- ADR-006: Identities — Swappable Reasoning Profiles (Superseded by ADR-014)
- ADR-014: Identity Stack — Pushdown Identities with Dynamic System Prompt Injection (Superseded by ADR-015)
- ADR-007: Output Strategy — Polymorphic Validation via Strategy (Accepted)
- ADR-009: Runtime Home and Project Target — Separated Path Resolution (Accepted)
- ADR-010: Event Ownership — Strict Per-Layer Emission Matrix (Accepted)
- ADR-011: Tracing and Metrics — Bus-Addons, Not Bus-Replacements (Accepted)
- ADR-012: Stable sessionId and unified sessionsDir root (Accepted)
- ADR-013: Agent Result — Hide parse complexity from Runtime (Accepted)
- ADR-014: Workflow SDK — Public Facade over Internal Wire (Accepted)
- ADR-015: Tool-Based Agent Delegation — delegate_agent Tool (Accepted)
- ADR-016: Agent Output Strategies — Controlled Predictable Outputs (Accepted)
- ADR-017: Agent Consolidation — Reduce to Four Pre-Registered Agents (Accepted)
- ADR-018: Workflow SDK Defaults — Agents Inferred from Wire (Accepted)
- ADR-019: Delegate Output Contracts — Structured Routing and Orchestration Results (Accepted)
- ADR-020: Parsed Output and ExecutionResult — Type-Safe SDK Results (Accepted)
- ADR-021: Summary Context Manager — LLM-Based Context Compression (Accepted)
- ADR-022: Identity Ownership — Agent-Level Stack with Wire-Level Wiring (Accepted)

## Learnings

- 001: Runtime is not thread-safe for concurrent execution
- 002: Context trimming breaks tool/assistant message pair integrity
- 003: Runtime emitted events but agent transitions were invisible — AGENT_SWITCH was missing
- 004: The "Runtime" owner in the event matrix is a layer, not a class — Context emits CONTEXT_TRIM under it
- 005: Observability is bus-additive. Adding `parentSpanId` to `EventMetadata` (one optional field) and wiring two ports (`Tracer`, `Metrics`) is enough for tracing, metrics, and cost tracking — no bus rewrite.
- 006: `ExecutionContext.reset()` rotating `sessionId` per `start()` is a foot-gun — it broke the correlation between the wire-level session and the per-stage events. The fix is to keep `sessionId` readonly and use `traceId` as the per-stage identifier. See ADR-012.
- 007: Files scoped by `(sessionId, traceId)` give per-execution isolation without introducing a new identifier. Each `Runtime.start()` writes to its own set of `<sessionId>-<traceId>.jsonl` files — clean replay, zero file contention under concurrent execution.

## Next

| Priority | Task                   | Detail                                                                                                                                                                                   |
| -------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | **SDK documentation**  | ✅ SDK README updated with all methods, typed results, architecture. Pending GitHub Pages / formal doc site                                                                              |
| 2        | **SDK embeddability**  | `exports` map, build pipeline, stable public surface (`Workflow`, types)                                                                                                                 |
| 3        | **Phase 18 follow-up** | Accept optional `sessionId` in `WireConfig`. `Wire.replaySession(id)` factory.                                                                                                           |
| 4        | **Workflow SDK v2**    | ✅ `chain()` sequential pattern, ✅ `parsed` output with type-safe access (ADR-020), ✅ types split to `types.ts`. Remaining: custom agents API, identities exposure, context management |

## Investigations

- **ContextManager strategies**: sliding window, summary, relevance, role-aware
- **Cache evolution**: checkpointing + resume, LLM response cache (ADR-003)
- **Library/SDK embeddability**: `exports` map, build pipeline, stable public surface. See CHANGELOG.
- **Open orphan events**: `MODEL_ERROR` (low priority, no consumer).
- **OTel exporter for the Tracer port**: future adapter for external observability backend.
- **SDK formal documentation**: GitHub Pages, Docusaurus or VitePress site with API reference (from JSDoc), guides, and examples.

## History

| Task                                  | Phase        |
| ------------------------------------- | ------------ |
| SDK chain() + parsed output + ADR-020 | SDK v2       |
| Execution isolation by traceId        | 18           |
| Stable sessionId + sessionsDir root   | 18 (partial) |
| Observability (Tracing + Metrics)     | 15           |
| Plan step complexity                  | 17           |
| Runtime paths separation              | 19           |
| Identity system (PatternLibrary)      | 16           |
| Output Strategy Pattern               | 13           |
| Agentic loop pipeline                 | 14           |
| Tool contract fixes                   | 12           |
| Guardrails                            | 11           |
| ConfigService injection               | 10           |
| Component Docs                        | 9            |
| Runtime + StateMachine                | 8            |
| Agent and Execution Loop              | 7            |
| EventBus                              | 6            |
| History and Context Management        | 5            |
| ADR-015 — Agent-owned identity stack  | 16           |

_Design decisions: `docs/adrs/` · Learnings: `docs/learnings/` · Strategy: `docs/STRATEGY.md` · History: `CHANGELOG.md`_
