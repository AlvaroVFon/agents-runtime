# Learning 001: Runtime no es thread-safe para ejecución concurrente

## Contexto

Queríamos ejecutar N agentes concurrentemente con `Promise.all(agents.map(a => loop.execute(a.name, a.task)))`.

## Descubrimiento

`Runtime` comparte estado interno que se corrompe con ejecución concurrente:

```
Runtime
  ├─ stateMachine ← no está diseñada para acceso concurrente
  ├─ executionContext ← reset() de una ejecución pisaría la otra
  └─ history ← mensajes de distintos agentes se entremezclan
```

Cada `Loop.execute()` llama secuencialmente a `start()`, `step()`, `finish()` sobre el mismo Runtime. Dos loops concurrentes pisarían el estado del otro.

## Implicaciones

Para ejecutar N agentes concurrentemente:

- **Aislar por ejecución**: cada agente necesita su propio Runtime con `history` y `contextManager` dedicados.
- **Compartir infraestructura**: `eventBus`, `providers`, `tools` pueden ser singleton — no tienen estado por-ejecución.
- **Diseño actual**: `bootstrap()` crea un único Runtime completo. No hay manera limpia de crear N Runtimes compartiendo infraestructura.

## Conexión con roadmap

Esto es exactamente lo que resolvería un sistema de **sesiones** (Session Management). Cada sesión sería un Runtime lightweight con sus propios history + contextManager + executionContext, compartiendo event bus y providers del padre.

## Archivos relevantes

- `src/core/runtime/runtime.ts` — el Runtime compartido
- `src/adapters/loops/step_loop.adapter.ts` — Loop que consume Runtime
- `src/wire/wire.ts` — `bootstrap()` crea un único Runtime
