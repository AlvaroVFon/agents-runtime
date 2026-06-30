# RuntimePaths

**Responsibility**: Port that separates two spatial concerns — where the package lives (`runtimeHome`, `configPath`, `identitiesDir`, `sessionsDir`, `envFile`) and what the agent explores (`projectTarget`).

**Role in the system**: Before this port, every filesystem lookup went through `process.cwd()`, which meant the runtime could not tell "the package" apart from "the project the user is inspecting" and silently contaminated the latter. `RuntimePaths` makes that distinction explicit: identities, config, and sessions are anchored to the package, while the agent's exploration target is anchored to the cwd. The `Wire` is the composition root that owns one `RuntimePaths` instance and propagates it to every wire that needs filesystem access.

**Single tracing root (ADR-012)**: All per-session tracing artifacts (events, history, metrics, logs) live under `sessionsDir`, organized by concern in subdirectories. There is no separate `logsDir` — it was removed because splitting the bundle across two roots made it easy to mix per-session data with cross-session aggregates. The single root is `sessionsDir`; the four subdirs are `events/`, `history/`, `metrics/`, and `logs/` (the last is reserved for future Logger port integration — currently unwired).

**Dependencies**: None
