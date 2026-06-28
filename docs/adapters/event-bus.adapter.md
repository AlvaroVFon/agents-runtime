# EventBusAdapter

**Responsibility**: Implements the `EventBus` interface wrapping Node.js `EventEmitter`. Handles typed emit, subscribe/unsubscribe, metadata enrichment, and handler error logging.

**Role in the system**: The single production EventBus implementation. Generates `traceId`, `spanId`, `timestamp`, and `sequence` per event. Wraps handlers with error boundaries that log via the injected `Logger`. Accepts an optional `EventStore` for event persistence.
