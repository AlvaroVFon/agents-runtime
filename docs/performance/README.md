# Performance & Measurement

Tools for measuring, analyzing, and optimizing the runtime's context and token consumption.

## Index

| Document                                   | Description                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| [measurement.md](./measurement.md)         | Guide for measuring tool outputs — available metrics, how to interpret them, and how to analyze per-tool consumption |
| [analyze_metrics.ts](./analyze_metrics.ts) | Standalone script to parse JSONL metric files and generate detailed post-run reports                                 |

## Available Metrics

The `MetricsCollector` exposes the following context-consumption-related metrics:

| Metric               | Type      | Labels       | Source                                           |
| -------------------- | --------- | ------------ | ------------------------------------------------ |
| `tool.calls`         | counter   | `{toolName}` | TOOL_COMPLETE                                    |
| `tool.latency_ms`    | histogram | `{toolName}` | TOOL_COMPLETE                                    |
| `tool.errors`        | counter   | `{toolName}` | TOOL_ERROR                                       |
| `tool.output_chars`  | counter   | `{toolName}` | TOOL_COMPLETE — total output characters          |
| `tool.output_tokens` | counter   | `{toolName}` | TOOL_COMPLETE — estimated total tokens (chars/4) |
| `tokens.prompt`      | counter   | `{modelId}`  | MODEL_RESPONSE                                   |
| `tokens.completion`  | counter   | `{modelId}`  | MODEL_RESPONSE                                   |

## Recommended Analysis Flow

1. **Run** a representative agent session
2. **Review** the summary printed by `MetricsCollector` at the end of the run (includes per-tool breakdown)
3. **Run** the analysis script on the metrics file for a more detailed breakdown:
   ```bash
   pnpm analyze:metrics sessions/metrics/<sessionId>-<traceId>.jsonl
   ```
4. **Identify** which tools generate the most output and prioritize optimizations
