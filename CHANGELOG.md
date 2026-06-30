# Changelog

Session-level history of completed work. For forward-looking roadmap, see `ROADMAP.md`.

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
