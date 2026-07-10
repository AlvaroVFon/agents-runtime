# Core

**Ports and domain contracts — the inner hexagon.**

`src/core/` defines interfaces and transversal types with zero
infrastructure dependencies. Every significant contract has a
component doc in `docs/core/`.

## Submodules

| Module        | Responsibility                                                         | Doc                                                          |
| ------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `agent/`      | Agent interface, registry, system prompt builder, output strategies    | [agent.md](../../docs/core/agent.md)                         |
| `config/`     | Typed config access (defaults → config.json → env → overrides)         | [config.md](../../docs/core/config.md)                       |
| `context/`    | Message window management (sliding window, truncation, orphan cleanup) | [context.md](../../docs/core/context.md)                     |
| `estimator/`  | Token counting for context window enforcement                          | [estimator.md](../../docs/core/estimator.md)                 |
| `events/`     | EventBus interface, EventHandlerRegistry, EventStore contract          | [events.md](../../docs/core/events.md)                       |
| `history/`    | Conversation history contract (append, getWindow, async iterable)      | [history.md](../../docs/core/history.md)                     |
| `identities/` | IdentityRegistry interface, manifest validator, identity types         | [identity_registry.md](../../docs/core/identity_registry.md) |
| `logger/`     | Logger interface (debug, info, warn, error)                            | [logger.md](../../docs/core/logger.md)                       |
| `loop/`       | StepLoop and PlanBuildReviewLoop orchestrators                         | [loop.md](../../docs/core/loop.md)                           |
| `metrics/`    | Metrics collector interface and pricing model                          | [metrics.md](../../docs/core/metrics.md)                     |
| `model/`      | Model interface and response types                                     | [model.md](../../docs/core/model.md)                         |
| `paths/`      | Runtime paths contract (session, config, identities roots)             | [runtime_paths.md](../../docs/core/runtime_paths.md)         |
| `provider/`   | Provider interface, ProvidersRegistry, ProviderId                      | [provider.md](../../docs/core/provider.md)                   |
| `runtime/`    | Runtime state machine, ExecutionContext, Runtime orchestrator          | [runtime.md](../../docs/core/runtime.md)                     |
| `tool/`       | Tool contract, ToolRegistry, identity tools (push, pop, load)          | [tool.md](../../docs/core/tool.md)                           |
| `tracing/`    | Tracer interface for distributed tracing                               | [tracing.md](../../docs/core/tracing.md)                     |
| `types/`      | Shared message types (UserMessage, AssistantMessage, etc.)             | [types.md](../../docs/core/types.md)                         |

## Rules

- **No infrastructure imports** — only `node:` and `core/` internal types.
  No adapters, no SDKs, no filesystem access.
- **Adapters implement these contracts** — wires instantiate them.
- **Keep it lean** — if it can be expressed as a type or interface, it
  belongs here. If it has side effects, it belongs in an adapter.
