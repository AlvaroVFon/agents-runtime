# InMemoryMetrics

**Responsibility**: In-memory implementation of the `Metrics` port. Holds counters and histograms as a `Map` keyed by name + sorted-labels JSON, exposes `snapshot()`, and flushes the snapshot to a JSONL file on demand.

**Role in the system**: The single production Metrics registry. `Counter` and `Histogram` are the two primitive types; aggregations (sum, count, p50, p95) are computed at snapshot time, not on each `inc()` / `record()`. The cost metric (`cost.usd`) is fed by the `MetricsCollector` subscriber using the `pricing` table. Flush is explicit, not automatic; the consumer (typically the `MetricsCollector` on `RUNTIME_STOP`) decides when and where to persist.

**Dependencies**: `Metrics` port (`@/core/metrics/metrics_interface.ts`), `node:fs`, `node:stream/promises`.
