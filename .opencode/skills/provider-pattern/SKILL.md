---
name: provider-pattern
description: Use when creating, modifying, or reviewing a provider module. Each provider follows a 4-adapter pattern with DI client injection and singleton adapters.
---

# Provider Pattern

Cada provider vive en `src/libs/providers/<provider>/` y sigue esta estructura:

```
src/libs/providers/<provider>/
  provider_adapter.ts    # Implementa Provider interface (recibe client por DI)
  model_adapter.ts       # Implementa Model interface para ese provider
  message_adapter.ts     # MessageAdapter class — mapea Message ↔ wire format
  tool_adapter.ts        # ToolAdapter class — mapea Tool ↔ wire format
```

## Reglas

- `provider_adapter.ts` — constructor recibe el SDK client por DI (inversión de dependencias). Nunca crea el client internamente.
- `message_adapter.ts` y `tool_adapter.ts` — son clases con un singleton exportado:

```ts
export class XxxAdapter {
  // métodos de instancia
}
export const xxxAdapter = new XxxAdapter()
```

- `model_adapter.ts` — el constructor recibe `capabilities: ModelCapabilities` como tercer parámetro. El provider las obtiene via API antes de construir el modelo.
- `chatStream()` en model_adapter devuelve `AsyncIterable<StreamChunk>` usando `mapAsyncIterable` helper. No usa `async *` ni `yield`.
- Tests siguen el mismo path: `tests/libs/providers/<provider>/<nombre>.test.ts`

## Adapter naming

| Archivo | Clase | Singleton |
|---------|-------|-----------|
| `message_adapter.ts` | `MessageAdapter` | `messageAdapter` |
| `tool_adapter.ts` | `ToolAdapter` | `toolAdapter` |
| `model_adapter.ts` | `<Provider>Model` | — |
| `provider_adapter.ts` | `<Provider>Provider` | — |
