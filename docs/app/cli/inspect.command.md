# Inspect Command

**Responsibility**: CLI command that reads a session's `events.jsonl` (and optional `metrics.jsonl`) and prints a human-readable summary, or a JSON dump for tooling.

**Role in the system**: `agent-runtime inspect <sessionId>` is the post-mortem tool. It loads the events, aggregates counts and latencies per model/tool, totals tokens, computes cost (using the same `pricing` table as the `MetricsCollector`), and prints a one-screen summary. Flags: `--events` (timeline of every event), `--metrics` (the metrics snapshot), `--trace <id>` (filter by traceId — corresponds to one `Runtime.start()` cycle inside the parent session), `--json` (machine-readable output), `--events-path` / `--metrics-path` (override the default locations under `sessions/events/` and `sessions/metrics/`).

**Dependencies**: `Event`/`EventMetadata` (`@/core/events/types.ts`), `MetricSnapshot` (`@/core/metrics/metrics_interface.ts`), `pricing` (`@/core/metrics/pricing.ts`), `FilePaths` for default locations.
