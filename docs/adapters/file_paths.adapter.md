# FilePaths

**Responsibility**: `RuntimePaths` adapter that resolves the package root via `findUp` from `import.meta.dirname` (looking for the nearest `package.json` with `"name": "agent-runtime"`) and exposes configurable overrides through constructor options and environment variables.

**Role in the system**: Sole entry point for path resolution. Constructor options win, then `AGENT_RUNTIME_*` env vars, then auto-detection. `sessionsDir` falls back to `~/.local/share/agent-runtime/` (XDG-style) when the runtime-home path is not writable, so a globally installed `agent-runtime` can still record sessions without polluting the system package. `projectTarget` is always `process.cwd()` and is not overridable — that is the agent's exploration target by design.

**Single tracing root (ADR-012)**: There is no `logsDir` on the port. All per-session tracing artifacts (events, history, metrics, logs) live under `sessionsDir/<concern>/<sessionId>.jsonl` (e.g. `sessionsDir/events/<id>.jsonl`, `sessionsDir/metrics/<id>.jsonl`). The `AGENT_RUNTIME_LOGS_DIR` env var is no longer honored.

**Dependencies**: `RuntimePaths` (`@/core/paths/runtime_paths.interface.js`)
