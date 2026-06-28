# StatsCollector

**Responsibility**: Tracks model/tool call counts, latencies, and errors by subscribing to emitted events. Prints a summary on `RUNTIME_STOP`.

**Role in the system**: Provides a lightweight summary at the end of each session — duration, steps, model calls + avg latency, tool calls + avg latency + errors. No agregators, no pipelines, no external dependencies. Single instance with plain counters.
