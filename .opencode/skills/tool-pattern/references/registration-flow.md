# Tool Registration and Provider Flow

```
ToolRegistry (injected)
   |
   v
Provider  ────  getAll()  ────>  Model
                                      |
                                      v
                              ToolAdapter (per provider)
                                      |
                                      v
                              wire format (Ollama, etc.)
```

- `ToolRegistry` (`src/core/tool/tool_registry.ts`) — `register`, `get`, `getAll`. Throws on duplicate names or unknown lookups.
- `Provider.getModel()` receives `agent.tools` in `GetModelConfig`, so each agent's model only sees the tools that agent is allowed to call.
- The `Model` feeds the tools to the provider's `ToolAdapter`, which maps the domain `Tool` to the wire format (see `provider-pattern`).

Concrete wiring lives in the composition root (e.g. `src/wire/wire.ts`) and is not part of this pattern.
