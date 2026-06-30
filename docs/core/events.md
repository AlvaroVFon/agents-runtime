# Events

**Responsibility**: Typed pub/sub system for emitting and subscribing to lifecycle events across the runtime.

**Role in the system**: The `EventBus` interface is the communication backbone. Components emit events (model requested, tool started, agent stepped) without knowing who listens. Subscribers react decoupled — currently `ConsoleEventSubscriber` for visibility, `MetricsCollector` for counters, and `FileEventStore` for persistence. The `EventStore` interface allows plugging in a store for event query and retention. Each event carries `traceId`, `spanId`, optional `parentSpanId`, `timestamp`, `sequence`, and `sessionId` in its `EventMetadata`.

**Identity in metadata (ADR-012)**: `metadata.sessionId` is the **wire-level session id** (set by `SessionWire` at boot, stable for the lifetime of the `Wire`). `metadata.traceId` is the **execution id** (one per `Runtime.start()` cycle; rotated by `ExecutionContext.reset()`). The two are independent: a parent session has one `sessionId` and N `traceId`s (one per stage of the pipeline). Consumers correlating a stage of work use `traceId`; consumers correlating the whole run use `sessionId`.

**Dependencies**: `EventStore`, `Event` types (`EventType`, `EventPayloads`, `EventMetadata`, `EventHandler`)
