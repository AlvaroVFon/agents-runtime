# EventBusWire

**Responsibility**: Creates the `EventBusAdapter` and wires its subscribers (`ConsoleEventSubscriber` for logging, `MetricsCollector` for runtime metrics).

**Role in the system**: Runs sixth in the wire sequence. The bus is configured with session metadata and backed by `FileEventStore` for JSONL persistence. `InMemoryMetrics` is exposed as a public readonly field for external consumers (e.g., the `inspect` command). Subscribers are attached during `initialize()`.

**Dependencies**: `EventBusAdapter` (`@/adapters/events/event_bus.ts`), `EventStore` (`@/core/events/event_store_interface.ts`), `Logger` (`@/core/logger/logger_interface.ts`), `ConsoleEventSubscriber` (`@/adapters/events/subscribers/console_event_subscriber.ts`), `MetricsCollector` (`@/adapters/events/subscribers/metrics_collector_subscriber.ts`), `InMemoryMetrics` (`@/adapters/metrics/in_memory_metrics.ts`)
