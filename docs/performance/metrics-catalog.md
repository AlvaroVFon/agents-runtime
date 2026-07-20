# Metrics Catalog

> What we track, why we track it, and what we intend to measure.
> Last updated: 2026-07-20

## Purpose

Every metric tracked by the `MetricsCollector` serves a specific diagnostic goal.
This document catalogs them by domain and explains the intent behind each one.

---

## Model Metrics

| Metric              | Type      | Labels      | Purpose                              |
| ------------------- | --------- | ----------- | ------------------------------------ |
| `model.calls`       | counter   | `{modelId}` | How many times the model was invoked |
| `model.latency_ms`  | histogram | `{modelId}` | Response time distribution per model |
| `tokens.prompt`     | counter   | `{modelId}` | Total prompt tokens consumed         |
| `tokens.completion` | counter   | `{modelId}` | Total completion tokens generated    |
| `cost.usd`          | counter   | `{modelId}` | Estimated cost via `pricing.ts`      |

**Intent**: Understand per-model cost and latency. Answers: "which model is most expensive?", "is latency spiking?".

---

## Tool Metrics

| Metric               | Type      | Labels       | Purpose                                    |
| -------------------- | --------- | ------------ | ------------------------------------------ |
| `tool.calls`         | counter   | `{toolName}` | How many times each tool was called        |
| `tool.latency_ms`    | histogram | `{toolName}` | Tool execution time distribution           |
| `tool.errors`        | counter   | `{toolName}` | Error count per tool                       |
| `tool.output_chars`  | counter   | `{toolName}` | Total characters in tool outputs           |
| `tool.output_tokens` | counter   | `{toolName}` | Estimated tokens (chars/4) in tool outputs |

**Intent**: Identify which tools produce the most context output.
Answers: "which tool floods the context?", "how much context is tool output vs. model output?".

---

## Message Composition Metrics

| Metric           | Type      | Labels   | Purpose                                   |
| ---------------- | --------- | -------- | ----------------------------------------- |
| `message.tokens` | histogram | `{role}` | Token count distribution per message role |

Tracked roles:

- `assistant` — from `MODEL_RESPONSE.completionTokens`
- `tool` — from `TOOL_COMPLETE.outputTokens`

**Intent**: Understand context composition by message type.
Answers: "are tool messages disproportionately large?", "what's the average assistant message size?".

---

## Context Window Metrics

| Metric                 | Type      | Labels | Purpose                                             |
| ---------------------- | --------- | ------ | --------------------------------------------------- |
| `context.trim_count`   | counter   | —      | How many times the context was trimmed              |
| `context.trim_savings` | counter   | —      | Total tokens saved by trimming                      |
| `context.trim_ratio`   | histogram | —      | Ratio of kept (afterTokens / beforeTokens) per trim |

**Intent**: Understand context pressure.
Answers: "is the context window being exhausted?", "how aggressively are we trimming?", "how many messages survive trimming?".

---

## Agent & Workflow Metrics

| Metric            | Type    | Labels | Purpose                                       |
| ----------------- | ------- | ------ | --------------------------------------------- |
| `runtime.started` | counter | —      | Runtime start count (should be 1 per session) |
| `agent.steps`     | counter | —      | Total agent steps (iterations)                |
| `agent.switches`  | counter | —      | How many agent handoffs occurred              |
| `workflow.steps`  | counter | —      | Workflow step count                           |

**Intent**: Understand orchestration complexity.
Answers: "how many steps did the agent take?", "was there delegation?".

---

## Derived Metrics (calculated from counters)

| Metric                           | Formula                                                    | What it measures                              | Target        |
| -------------------------------- | ---------------------------------------------------------- | --------------------------------------------- | ------------- |
| **TOR** (Tool Output Ratio)      | `tool_output_tokens / (prompt_tokens + completion_tokens)` | Fraction of context consumed by tool outputs  | < 0.6         |
| **TER** (Token Efficiency Ratio) | `tool_tokens / total_history_tokens`                       | Fraction of total history that is tool output | < 0.5         |
| **OPC** (Output Per Call)        | `tool_output_chars / tool.calls`                           | Average output size per tool invocation       | < 5,000 chars |
| **Context Utilization**          | `(afterTokens / contextWindow)`                            | How much of the context window is used        | 0.4–0.8       |

---

## What We Don't Track (Yet)

| Gap                        | Why                                                             | Next step                                     |
| -------------------------- | --------------------------------------------------------------- | --------------------------------------------- |
| System prompt token count  | System prompts are injected at the model level, not via history | Could sample from MODEL_RESPONSE if available |
| Per-iteration context size | Needs snapshot at each step                                     | Could emit event from `Context.getWindow()`   |
| User message size          | Initial task size is not tracked separately                     | Could add event on `Runtime.start()`          |
| Trim event rate over time  | Need timeline of trim events                                    | Available in events JSONL, not summarized     |

---

## File Mapping

| File                           | Contains                           | Used by                          |
| ------------------------------ | ---------------------------------- | -------------------------------- |
| `sessions/metrics/<sId>.jsonl` | Aggregated counters and histograms | `pnpm analyze:metrics`           |
| `sessions/history/<sId>.jsonl` | Per-message token counts and roles | `pnpm analyze:metrics --history` |
| `sessions/events/<sId>.jsonl`  | Raw event stream with payloads     | `pnpm inspect <sId>`             |
