# Adapters

**Concrete implementations of the core ports — the outer hexagon.**

Each adapter category implements one or more contracts from `src/core/`.
Production adapters live here; test doubles live in `tests/`.

## Adapter inventory

| Category              | Adapter                                                                | Implements           | Doc                                                                                    |
| --------------------- | ---------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------- |
| `config/`             | `ConfigService` + `EnvLoader`                                          | `ConfigService`      | [config.md](../../docs/core/config.md)                                                 |
| `events/`             | `EventBusAdapter`                                                      | `EventBus`           | [event-bus.adapter.md](../../docs/adapters/event-bus.adapter.md)                       |
| `events/`             | `FileEventStore`                                                       | `EventStore`         | [file-event-store.adapter.md](../../docs/adapters/file-event-store.adapter.md)         |
| `events/subscribers/` | `ConsoleEventSubscriber`                                               | `EventHandler`       | [console-event.subscriber.md](../../docs/adapters/console-event.subscriber.md)         |
| `events/subscribers/` | `MetricsCollector`                                                     | `EventHandler`       | [metrics_collector.subscriber.md](../../docs/adapters/metrics_collector.subscriber.md) |
| `history/`            | `JsonlHistory`                                                         | `History`            | [jsonl-history.adapter.md](../../docs/adapters/jsonl-history.adapter.md)               |
| `identities/`         | `FileIdentityRegistry`                                                 | `IdentityRegistry`   | [file_identity_registry.md](../../docs/adapters/file_identity_registry.md)             |
| `identities/`         | `IdentityFilesystem`                                                   | (internal)           | —                                                                                      |
| `logger/`             | `ConsoleLogger` + `JsonlLogger`                                        | `Logger`             | [logger.md](../../docs/core/logger.md)                                                 |
| `metrics/`            | `InMemoryMetrics`                                                      | `Metrics`            | [in_memory_metrics.adapter.md](../../docs/adapters/in_memory_metrics.adapter.md)       |
| `paths/`              | `FilePaths`                                                            | `RuntimePaths`       | [file_paths.adapter.md](../../docs/adapters/file_paths.adapter.md)                     |
| `providers/ollama/`   | `OllamaProvider` + `OllamaModel`                                       | `Provider` + `Model` | [provider.md](../../docs/core/provider.md)                                             |
| `providers/openai/`   | `OpenAIProvider` + `OpenAIModel`                                       | `Provider` + `Model` | [provider.md](../../docs/core/provider.md)                                             |
| `tools/system/`       | `BashTool`, `GrepTool`, `ListDirTool`, `ReadFileTool`, `WriteFileTool` | `Tool`               | [tool.md](../../docs/core/tool.md)                                                     |
| `tracing/`            | `InMemoryTracer`                                                       | `Tracer`             | [in_memory_tracer.adapter.md](../../docs/adapters/in_memory_tracer.adapter.md)         |

## Rules

- May import any adapter and any core type.
- May **not** import from `src/wire/`.
- Each meaningful adapter has a component doc in `docs/adapters/`.
