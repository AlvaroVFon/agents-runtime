# ADR-011: Tracing and Metrics — Bus-Addons, Not Bus-Replacements

## Status

Accepted

## Context

Phase 15 adds observability to the runtime. The runtime already had:

- A `Logger` port (4 levels + `child()`)
- A `FileEventStore` that writes every event to JSONL
- Two subscribers: `ConsoleEventSubscriber` and `StatsCollector`

The task was to add **tracing** and **metrics** — the two primitives of any observability stack — without breaking the existing bus contract or the test suite that pins ownership of every event type.

Three real options were considered:

1. **Adopt OpenTelemetry** — install `@opentelemetry/sdk-node` plus exporters, wrap the providers, define `Resource` and `Instrumentation`, and let OTel's collector carry the spans.
2. **Build a custom OTel-like layer on top of the bus** — define `Tracer` and `Metrics` ports in the same shape as `Logger`, with in-memory adapters and JSONL persistence.
3. **Extend the bus itself to carry spans and metrics inline** — bake the registry into the `EventBusAdapter` and emit a `SPAN_END` event per span.

## Decision

**Option 2: in-house `Tracer` and `Metrics` ports, with subscribers and a CLI to read the resulting JSONL.**

The reasons are concrete:

- The bus already enriches every event with a unique `spanId`. Adding `parentSpanId` to `EventMetadata` (one optional field) is the smallest possible change that gives the bus a correlation mechanism. No new event types, no bus adapter rewrite, no Subscriber wiring change.
- The `Logger` port already has a `child()` method that returns a child logger with prefixed module name. The `Tracer.childContext(span)` follows the same shape: returns a bus `EventContext` that the caller can pass to `bus.emit()` so the emitted event is correlated to the span.
- JSONL is the runtime's existing persistence format. OTel exporters speak OTLP, which would require a second persistence path and a separate decoder. JSONL is already readable by the existing `EventStore` and the new `inspect` CLI.
- The `MetricsCollector` replaces the previous `StatsCollector` and uses the `Logger` port (instead of `console.log`) for its summary, which closes the open inconsistency from ADR-010's "subscribers are pure" rule.
- Cost tracking lands in the same change: the `MODEL_RESPONSE` payload gains a `usage` field (which the providers already populate); the `pricing` table maps `modelId` to `promptPerMTok` / `completionPerMTok` and computes USD per call. Unknown models log no warning and contribute zero cost — the runtime stays silent on gaps.

### Architecture

```
Runtime layer
   │
   │  emit(EventType.X, payload, { parentSpanId?, sessionId? })
   ▼
EventBusAdapter                  ← parentSpanId propagated to EventMetadata
   │
   ├──► FileEventStore           ← events.jsonl (audit log, source of truth)
   ├──► ConsoleEventSubscriber   ← human log
   ├──► MetricsCollector         ← counters + histograms → metrics.jsonl
   └──► [optional] future:        tracer exporter

Tracing (manual):
  tracer.startSpan('phase-x')
   │
   │  bus.emit(..., tracer.childContext(span))
   ▼
  InMemoryTracer.flush(...)       ← traces.jsonl
```

### Ports

- `Tracer` (`@/core/tracing/tracer_interface.ts`): `startSpan`, `endSpan`, `setAttribute`, `addEvent`, `childContext`, `getAll`, `flush`. Spans are plain objects with a unique `spanId`, a `traceId`, optional `parentSpanId`, `startTime`, `endTime`, `status`, `attributes`, and a list of `events`. The default `traceId` is a random UUID; callers may pin it (e.g. for a session) to group spans.
- `Metrics` (`@/core/metrics/metrics_interface.ts`): `counter`, `histogram`, `snapshot`, `flush`. Both are keyed by `name` + `labels` (sorted-key JSON for stable identity). The snapshot returns one line per counter or histogram in a uniform shape.
- `pricing` (`@/core/metrics/pricing.ts`): `priceFor(modelId, usage) → CostBreakdown` and `isPriced(modelId) → boolean`. The table is hardcoded in code; a future iteration may load it from config.

### CLI

`agent-runtime inspect <sessionId>` reads `events.jsonl` and (if present) `metrics.jsonl`, aggregates counts, latencies, tokens, and cost, and prints a one-screen summary. Flags: `--events` (full timeline), `--metrics` (raw snapshot), `--trace <id>` (filter by traceId), `--json` (machine-readable), `--events-path` / `--metrics-path` (override default locations).

### Compatibility

The bus change is **strictly additive** (`parentSpanId?: string` is an optional `EventMetadata` field; `parentSpanId?: string` is an optional `EventContext` field). Old subscribers that do not know about `parentSpanId` keep working — they ignore the field. Old events in `sessions/events/*.jsonl` keep reading — the field is undefined and the field presence is the only difference.

The `MODEL_RESPONSE` payload change **adds a field** (`usage`) but the field is required: tests that emit `MODEL_RESPONSE` manually were updated. The runtime layer is the only emitter; the tests that need the new shape were updated in the same commit.

## Consequences

### Positive

- **No new dependency** — zero additions to `package.json`. The observability surface is the same primitives the runtime already uses (`EventBus`, `Logger`, JSONL, stdlib `fs`).
- **Bus contract unchanged for callers** — code that emits events does not import the Tracer. The bus is a passthrough. Spans are an opt-in mechanism for code that wants hierarchical correlation.
- **Single source of truth for the audit log** — `events.jsonl` continues to be the timeline. Traces and metrics are derivable from it, and the CLI confirms it.
- **Inspect is read-only** — the CLI never writes to the events file. The `pricing` table is the only mutation path and it is a pure function of inputs.
- **Forward path to OTel** — the `Tracer` and `Metrics` ports are sufficient to plug an OTel exporter later without changing call sites. A `OtelTracer` adapter that wraps `NodeTracerProvider` would slot in next to `InMemoryTracer`.

### Negative

- **No automatic flushing** — the bus does not call `tracer.flush()` for the user. The `MetricsCollector` flushes on `RUNTIME_STOP`, but a long-running loop that never calls `RUNTIME_STOP` keeps the metrics in memory. A future iteration may add a flush-on-`RUNTIME_START` for a "previous session" snapshot.
- **Cost table is hardcoded** — adding a model means editing `src/core/metrics/pricing.ts`. Acceptable for a pedagogical runtime; production should load from config.
- **`inspect` is a one-shot command** — no live tail, no interactive mode, no web UI. Acceptable for a CLI; the JSON output is the integration point for any future UI.
- **No backpressure or retention on JSONL** — same as the bus, but worth restating. `sessions/events/*.jsonl` grows without bound.

## Alternatives Considered

### OpenTelemetry SDK (rejected)

`@opentelemetry/sdk-node` plus a JSONL exporter is a 5 MB install. It brings concepts (`Resource`, `Instrumentation`, `Context`, `SpanExporter`) that the runtime does not need. The OTel context propagation uses a separate C++-native mechanism (`AsyncLocalStorage`) that does not naturally interop with the bus's `EventContext`. We can adopt OTel as a **downstream exporter** (a `OtelTracer` adapter that wraps a `NodeTracerProvider`) without rearchitecting the bus.

### Bake span and metric state into the bus (rejected)

Emit `SPAN_START` and `SPAN_END` events from the bus itself. Rejected: the bus becomes a stateful service, not a transport. Subscribers that do not care about spans would have to filter out two events per span. Spans are the right abstraction for **explicit** code paths, not for the bus's existing flat `spanId`.

### Use the OTel wire format over JSONL (rejected)

Write OTLP JSON to disk and decode with an OTel library. Rejected: the runtime's existing JSONL is human-readable, has a single error-serialization rule, and is already documented. Two encodings in one runtime is a tax on the reader.

## Revert

To revert:

- Remove `parentSpanId` from `EventMetadata` and `EventContext` in `@/core/events/types.ts` and `@/core/events/event_bus_interface.ts`.
- Remove the `parentSpanId` line from `createMetadata()` in `@adapters/events/event_bus.ts`.
- Delete `src/core/tracing/`, `src/adapters/tracing/`, `src/core/metrics/`, `src/adapters/metrics/`.
- Revert the `MODEL_RESPONSE` payload to `{ modelId, durationMs }` and remove the `usage: response.usage` line in `Runtime.executeAgent()`.
- Revert the `EventBusWire.metrics` field; restore `StatsCollector` from git history.
- Remove the `inspect` command from `CliProgram`.
- Remove the corresponding test files.

The bus continues to work end-to-end without these subsystems. The runtime timeline and the JSONL files revert to their pre-Phase-15 shape.

## Changelog

- 2026-06-30: Initial draft and acceptance. Phase 15 ships with two ports, two in-memory adapters, the `MetricsCollector` subscriber, the `inspect` CLI, and a closed orphan-event set (5 events added to the runtime emission set).
