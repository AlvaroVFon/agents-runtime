# Tool Output & Context Consumption Measurement

> Last updated: 2026-07-20

## Purpose

Every tool call produces a `ToolResult.output` that enters the history and occupies space in the context window. Without limits, a single `read_file` of 20K lines can consume 80K+ tokens, displacing valuable messages from the history. This document describes how to measure that consumption to identify where to optimize.

## What Gets Measured

### At Runtime (MetricsCollector)

At the end of each run, `MetricsCollector` prints a summary like this:

```
═══════════════════════════════════
 Duration: 30.2s (15 steps)
 Model:   12 calls, avg 2.1s, 112.4K tokens ($0.28)
 Tools:   85 calls, avg 0.4s, 2 errors | 442.1KB out | 110.5K tok out
  bash:        47 calls, avg  1.2s |  212.4KB out |  53.1K tok
  read_file:   23 calls, avg  0.3s |  188.9KB out |  47.2K tok
  grep:        12 calls, avg  0.5s |   26.4KB out |   6.6K tok
  write_file:   3 calls, avg  0.1s |   14.4KB out |   3.6K tok
 Agents:  3 switches, 5 workflow steps
═══════════════════════════════════
```

Relevant columns:

| Column    | Description                               |
| --------- | ----------------------------------------- |
| `calls`   | Number of invocations for that tool       |
| `out`     | Total output characters (in bytes, KB/MB) |
| `tok out` | Estimated output tokens (chars/4)         |
| `avg`     | Average latency per call                  |

### Session Files (for offline analysis)

Three data sources:

#### 1. `sessions/history/<sessionId>-<traceId>.jsonl`

Each line contains `{ts, tokens, msg}`. For `role: "tool"` messages, `tokens` is the token estimate and `msg.content` is the full output. Enables per-message fine-grained analysis.

```jsonl
{"ts":"2026-07-20T...","tokens":4800,"msg":{"role":"tool","toolCallId":"tc1","content":"..."}}
{"ts":"2026-07-20T...","tokens":120000,"msg":{"role":"tool","toolCallId":"tc2","content":"..."}}  // ← big one
```

#### 2. `sessions/events/<sessionId>-<traceId>.jsonl`

Each line contains `{type, metadata, payload}`. For `tool:complete`:

```jsonl
{"type":"tool:complete","metadata":{...},"payload":{"toolName":"read_file","durationMs":350,"outputChars":48000,"outputTokens":12000}}
```

#### 3. `sessions/metrics/<sessionId>-<traceId>.jsonl`

Each line contains `{type, name, labels, value}` (counter) or `{type, name, labels, count, sum, ...}` (histogram). Aggregates from the entire session.

```jsonl
{"type":"counter","name":"tool.output_chars","labels":{"toolName":"read_file"},"value":480000}
{"type":"counter","name":"tool.output_tokens","labels":{"toolName":"read_file"},"value":120000}
```

## Key Metrics

### Tool Output Ratio (TOR)

```
TOR = tool_output_tokens / (prompt_tokens + completion_tokens)
```

Measures what fraction of total context is occupied by tool outputs. A TOR > 0.5 means more than half of the context tokens come from tool outputs.

**Reference**: TOR > 0.6 → optimization needed.

### Output Per Call (OPC)

```
OPC = total_output_chars / tool_calls
```

Average output per tool call. Helps identify specific tools producing disproportionately large outputs.

## Using the Analysis Script

```bash
# Analyze all available session metrics
pnpm analyze:metrics

# Analyze a specific session's metrics
pnpm analyze:metrics sessions/metrics/session-abc-123.jsonl

# With detailed output
pnpm analyze:metrics --verbose sessions/metrics/session-abc-123.jsonl
```

The script produces:

```
╔══════════════════════════════════════════════════════════════╗
║                   Tool Output Analysis                      ║
╚══════════════════════════════════════════════════════════════╝

Total tool output: 110,528 tok (442,100 chars)
Total context:     210,000 tok (prompt + completion)

Tool Output Ratio (TOR): 0.53 ← 53% of context
Recommended action: TOR > 0.6 → truncation needed

Breakdown:
  bash        47 calls | 212,343 chars | 53,086 tok | 48.0%
  read_file   23 calls | 188,900 chars | 47,225 tok | 42.7%  ← HIGHEST
  grep        12 calls |  26,423 chars |  6,606 tok |  6.0%
  write_file   3 calls |  14,434 chars |  3,609 tok |  3.3%

Per-call averages:
  read_file   avg 8,213 chars/call ← candidate for limit/offset
  bash        avg 4,518 chars/call
  grep        avg 2,202 chars/call
  write_file  avg 4,811 chars/call
```

## Interpreting Results

| Signal                            | Reading                           | Action                                            |
| --------------------------------- | --------------------------------- | ------------------------------------------------- |
| TOR > 0.6                         | Context dominated by tool outputs | Implement runtime truncation                      |
| `read_file` OPC > 10K chars       | Large files without chunking      | Add `offset`/`limit` to ReadFileTool              |
| `bash` output > 500K chars        | Commands with huge stdout         | Truncate bash outputs, consider `maxOutputTokens` |
| Single tool > 60% of total output | Extreme imbalance                 | Prioritize that tool's optimization               |

## Post-Measurement Recommendations

Once you identify which tools generate the most context:

1. **If read_file dominates** → implement chunking with `offset`/`limit` parameters
2. **If bash dominates** → implement truncation with a notice header
3. **If grep dominates** → check that `maxResults` isn't set too high
4. **If overall TOR is high** → implement centralized truncation in the Runtime
