# InMemoryTracer

**Responsibility**: In-memory implementation of the `Tracer` port. Holds spans as plain objects, supports `startSpan`/`endSpan`/`setAttribute`/`addEvent`, and flushes the recorded spans to a JSONL file on demand.

**Role in the system**: The single production Tracer. Keeps the spans list as a flat array — the tree is reconstructed by joining on `traceId` and `parentSpanId`. The Tracer does not auto-flush; the consumer (typically a wrapping subscriber or a test) calls `flush(filePath)` explicitly. No OpenTelemetry dependency: the JSONL format is consistent with the rest of the runtime's persistence layer.

**Dependencies**: `Tracer` port (`@/core/tracing/tracer_interface.ts`), `node:fs`, `node:stream/promises`, `node:crypto`.
