# Learning 002: Context trimming rompe integridad de mensajes tool/assistant

## Contexto

El `SlidingWindowContextManager.keepMostRecentWithinBudget()` itera los mensajes desde el más reciente al más antiguo y decide independientemente si cada mensaje entra en el presupuesto de tokens. No entiende relaciones semánticas entre mensajes.

## El bug

Cuando el presupuesto es ajustado, el algoritmo puede descartar un mensaje `assistant(toolCalls)` pero **retener el `tool` message que le responde**. Esto produce un array de mensajes inválido donde hay un `tool(toolCallId=abc)` sin su correspondiente `assistant(toolCalls=[{id: abc}])` inmediatamente antes.

Proveedores como **DeepSeek** (a través de OpenCode Go) rechazan esto con:

```
400 Error from provider (DeepSeek): Messages with role 'tool' must be a response to a preceding message with 'tool_calls'
```

## Causa raíz

El algoritmo de trimming trata cada mensaje como una unidad independiente. No forma grupos atómicos assistant+tools. En el código original:

```ts
// src/adapters/context/sliding_window_context_manager.ts — antes del fix
for (let i = entries.length - 1; i >= 0; i--) {
  if (used + entry.tokens <= budget) {
    candidates.push(entry) // decisión individual por mensaje
  }
}
```

## Fix aplicado

Dos correcciones:

1. **Safety net en el ContextManager**: post-processing `removeOrphanedToolMessages()` que barre el resultado y elimina cualquier `tool` message cuyo `toolCallId` no tenga un `assistant(toolCalls)` con el mismo ID en el resultado. Ver `sliding_window_context_manager.ts:71-84`.

2. **ContextWindow real del modelo**: el `OpenAIProvider.fetchCapabilities()` hardcodeaba `contextWindow: 8192` para todos los modelos, cuando DeepSeek V4 Flash soporta 128K. El default ahora es 128000, con overrides para modelos OpenAI conocidos. Ver `provider.adapter.ts:48-72`.

## Lecciones

- **Cuando trabajes con tool calling, assistant(toolCalls) y tool messages forman una unidad lógica inseparable.** Cualquier algoritmo que opere sobre el array de mensajes (trim, reorder, filter) debe tratar estos pares como atómicos.
- **No asumas que el contextWindow de un modelo.** Verifica contra la documentación del provider.
- **Proveedores varían en tolerancia:** DeepSeek es estricto (rechaza el batch entero), otros proveedores podrían ignorar tools huérfanos silenciosamente. Siempre es mejor ser correcto.
- **En sesiones de producción con 128K de contexto, el sliding window rara vez se llena**, pero el safety net es barato (O(n)) y previene crashes difíciles de debuggear.

## Conexión con roadmap

Ver ROADMAP.md: "Estudio de ContextManagers" — investigar estrategias más sofisticadas (hybrid summary, relevance-based, role-aware) que respeten atomicidad de exchanges completos.

## Archivos relevantes

- `src/adapters/context/sliding_window_context_manager.ts` — fix del orphaned tool cleanup
- `src/adapters/providers/openai/provider.adapter.ts` — fix del contextWindow default
- `tests/adapters/context/sliding_window_context_manager.test.ts` — tests del tool pairing
