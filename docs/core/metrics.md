# Metrics

**Responsibility**: Typed counter and histogram registry for the runtime. Aggregates from the EventBus via subscribers and exposes a snapshot for inspection, logging, and persistence.

**Role in the system**: A counter increments on each emission; a histogram records a value per emission (typically a duration in ms or a token count). Counters and histograms are keyed by `name` and `labels` (a `Record<string, string>`). Labels are normalised — `{a:'1',b:'2'}` and `{b:'2',a:'1'}` resolve to the same counter. The `MetricsCollector` subscriber listens to `MODEL_RESPONSE`, `TOOL_COMPLETE`, `TOOL_ERROR`, `AGENT_STEP`, `AGENT_SWITCH`, `WORKFLOW_STEP_DONE`, `RUNTIME_START`, and `RUNTIME_STOP` and feeds the registry. On `RUNTIME_STOP` it logs a human-readable summary via the `Logger` port and flushes the snapshot to `sessions/metrics/<sessionId>.jsonl` (under the single `sessionsDir` root).

**Dependencies**: `Logger` (for summary), `EventBus` (via subscribers). The `pricing` module in this folder provides a static price table for known model IDs and computes cost in USD per call. Models not in the table are tracked for tokens but contribute zero cost.
