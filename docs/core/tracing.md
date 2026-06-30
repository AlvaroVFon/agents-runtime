# Tracing

**Responsibility**: Hierarchical span tracking for explicit code paths. Spans carry a `traceId`, a `spanId`, an optional `parentSpanId`, attributes, and child events. The `Tracer` port lets callers wrap a unit of work in a span and emit correlated child events through the EventBus.

**Role in the system**: The EventBus already enriches every event with a unique `spanId`, but those spans are flat (no parent). The Tracer is the manual mechanism: code that wants a hierarchical trace creates a span, then emits child events using `tracer.childContext(span)` as the bus `EventContext`. The bus passes `parentSpanId` through into `EventMetadata`. The Tracer does not subscribe to the bus — it is a passive store, and a flush to JSONL is the consumer's responsibility (typically the `Tracer` owner after a `RUNTIME_STOP`).

**Dependencies**: `EventContext` (from `@/core/events/event_bus_interface.ts`) — `childContext()` returns one. `randomUUID` from `node:crypto`.
