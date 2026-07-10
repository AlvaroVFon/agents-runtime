# Wire

**Composition root — dependency injection and subsystem assembly.**

`Wire` is the single production entry point. Constructor runs every
sub-wire in dependency order, threads their outputs into the `Runtime`
constructor, and exposes `createLoop()` / `createPipelineLoop()`.

## Wire sequence

| Order | Wire             | Assembles                                              | Doc                                                      |
| ----- | ---------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| 1st   | `SessionWire`    | SessionId, session directories                         | [session_wire.md](../../docs/wire/session_wire.md)       |
| 2nd   | `IdentitiesWire` | FileIdentityRegistry, identity tools, catalog          | [identities_wire.md](../../docs/wire/identities_wire.md) |
| 3rd   | `ToolsWire`      | ToolRegistry with all system + identity tools          | [tools_wire.md](../../docs/wire/tools_wire.md)           |
| 4th   | `ProvidersWire`  | Ollama + OpenAI providers, token estimator             | [providers_wire.md](../../docs/wire/providers_wire.md)   |
| 5th   | `AgentsWire`     | All 5 agents with role-specific tools + prompts        | [agents_wire.md](../../docs/wire/agents_wire.md)         |
| 6th   | `EventBusWire`   | EventBus, subscribers (console + metrics), event store | [event_bus_wire.md](../../docs/wire/event_bus_wire.md)   |
| 7th   | `HistoryWire`    | JsonlHistory, SlidingWindowContextManager, Context     | [history_wire.md](../../docs/wire/history_wire.md)       |

## Key design

- **Nothing imports from `wire/`** — it's a sink, not a source.
- Each sub-wire receives only what it needs (explicit constructor params),
  not a giant DI container.
- The top-level `Wire` exposes `sessionId`, `config`, `paths`, `eventBus`,
  and `metrics` as public readonly fields for external consumers
  (e.g., the `inspect` CLI command).

See [`wire.md`](../../docs/wire/wire.md) for the full component doc.
