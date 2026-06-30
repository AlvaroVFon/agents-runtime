# Events

**Responsibility**: Typed pub/sub system for emitting and subscribing to lifecycle events across the runtime.

**Role in the system**: The `EventBus` interface is the communication backbone. Components emit events (model requested, tool started, agent stepped) without knowing who listens. Subscribers react decoupled — currently `ConsoleEventSubscriber` for visibility, `MetricsCollector` for counters, and `FileEventStore` for persistence. The `EventStore` interface allows plugging in a store for event query and retention. Each event carries `traceId`, `spanId`, optional `parentSpanId`, `timestamp`, `sequence`, and `sessionId` in its `EventMetadata`.

**Dependencies**: `EventStore`, `Event` types (`EventType`, `EventPayloads`, `EventMetadata`, `EventHandler`)
