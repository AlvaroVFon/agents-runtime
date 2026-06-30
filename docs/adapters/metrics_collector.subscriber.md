# MetricsCollector

**Responsibility**: Bus subscriber that translates runtime events into `Metrics` registrations. Replaces the previous `StatsCollector` (which used `console.log` directly and lost the metrics when the process exited).

**Role in the system**: Subscribes to `RUNTIME_START`, `RUNTIME_STOP`, `AGENT_STEP`, `AGENT_SWITCH`, `WORKFLOW_STEP_DONE`, `MODEL_RESPONSE`, `TOOL_COMPLETE`, `TOOL_ERROR`. On `MODEL_RESPONSE` it computes cost via the `pricing` table and increments `cost.usd` for priced models. On `RUNTIME_STOP` it writes a summary via the `Logger` port and flushes the full snapshot to `sessions/metrics/<sessionId>.jsonl` (under the single `sessionsDir` root). The CLI `inspect` command reads that file to answer questions like "what was the average model latency for this session?".

**Dependencies**: `EventBus` (via `EventHandlerRegistry`), `Metrics` port, `Logger` port, `pricing` table.
