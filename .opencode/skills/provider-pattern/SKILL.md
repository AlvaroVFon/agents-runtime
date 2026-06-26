---
name: provider-pattern
description: Use when creating, modifying, or reviewing a provider module. Each provider follows a 4-adapter pattern with DI client injection and singleton adapters.
---

# Provider Pattern

Each provider lives in `src/adapters/providers/<provider>/` and follows this structure:

```
src/adapters/providers/<provider>/
  provider.adapter.ts    # Implements Provider interface (receives client via DI)
  model.adapter.ts       # Implements Model interface for that provider
  message.adapter.ts     # MessageAdapter class — maps Message ↔ wire format
  tool.adapter.ts        # ToolAdapter class — maps Tool ↔ wire format
```

## Rules

- `provider.adapter.ts` — constructor receives the SDK client via DI. Never creates the client internally.
- `message.adapter.ts` and `tool.adapter.ts` — classes with a singleton export:

```ts
export class XxxAdapter {
  // instance methods
}
export const xxxAdapter = new XxxAdapter()
```

- `model.adapter.ts` — constructor receives `capabilities: ModelCapabilities` as the third parameter. The provider fetches them via API before building the model.
- `chatStream()` in model.adapter returns `AsyncIterable<StreamChunk>` using the `mapAsyncIterable` helper. Does not use `async *` or `yield`.
- Tests mirror the same path: `tests/adapters/providers/<provider>/<name>.adapter.test.ts`

## Adapter naming

| File                  | Class                | Singleton        |
| --------------------- | -------------------- | ---------------- |
| `message.adapter.ts`  | `MessageAdapter`     | `messageAdapter` |
| `tool.adapter.ts`     | `ToolAdapter`        | `toolAdapter`    |
| `model.adapter.ts`    | `<Provider>Model`    | —                |
| `provider.adapter.ts` | `<Provider>Provider` | —                |

## Emitting events

- Providers should emit events via the `EventBus` (see eventbus-pattern skill)
- Use `EventHandlerRegistry` to subscribe to events when needed
- Events include: `MODEL_REQUEST`, `MODEL_RESPONSE`, `MODEL_ERROR`, `MODEL_STREAM_CHUNK`, `TOOL_START`, `TOOL_COMPLETE`, `TOOL_ERROR`
