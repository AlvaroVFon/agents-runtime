---
name: provider-pattern
description: Use when creating, modifying, or reviewing a provider module. Each provider follows a 4-adapter pattern with DI client injection and singleton adapters.
---

# Provider Pattern

Each provider lives in `src/libs/providers/<provider>/` and follows this structure:

```
src/libs/providers/<provider>/
  provider_adapter.ts    # Implements Provider interface (receives client via DI)
  model_adapter.ts       # Implements Model interface for that provider
  message_adapter.ts     # MessageAdapter class — maps Message ↔ wire format
  tool_adapter.ts        # ToolAdapter class — maps Tool ↔ wire format
```

## Rules

- `provider_adapter.ts` — constructor receives the SDK client via DI. Never creates the client internally.
- `message_adapter.ts` and `tool_adapter.ts` — classes with a singleton export:

```ts
export class XxxAdapter {
  // instance methods
}
export const xxxAdapter = new XxxAdapter()
```

- `model_adapter.ts` — constructor receives `capabilities: ModelCapabilities` as the third parameter. The provider fetches them via API before building the model.
- `chatStream()` in model_adapter returns `AsyncIterable<StreamChunk>` using the `mapAsyncIterable` helper. Does not use `async *` or `yield`.
- Tests mirror the same path: `tests/libs/providers/<provider>/<name>.test.ts`

## Adapter naming

| File                  | Class                | Singleton        |
| --------------------- | -------------------- | ---------------- |
| `message_adapter.ts`  | `MessageAdapter`     | `messageAdapter` |
| `tool_adapter.ts`     | `ToolAdapter`        | `toolAdapter`    |
| `model_adapter.ts`    | `<Provider>Model`    | —                |
| `provider_adapter.ts` | `<Provider>Provider` | —                |
