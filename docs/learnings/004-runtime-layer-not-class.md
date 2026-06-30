# Learning 004: El "Runtime owner" en la matriz de eventos no es la clase Runtime, es la capa

## Contexto

ADR-010 dice que la capa `Runtime` es dueña de `RUNTIME_*`, `STATE_*`,
`MODEL_*`, `TOOL_*`, `CONTEXT_TRIM` y `AGENT_*`. Pero cuando
implementamos `CONTEXT_TRIM`, el `emit` lo hace `Context.getWindow()`,
no `Runtime` directamente. La capa intermedia (`Context`,
`ContextManager`, `RuntimeStateMachine` wrapper) emite eventos que
la matriz atribuye al `Runtime`.

## Descubrimiento

La "capa Runtime" en la matriz no se mapea 1:1 a la clase
`Runtime.ts`. Es la **capa de ejecución runtime**: cualquier clase
que el `Runtime` compone y que dispara durante la ejecución de un
step cae bajo el mismo owner. Esto incluye:

- `Runtime` mismo: emite `RUNTIME_*`, `AGENT_*`, `MODEL_*`, `TOOL_*`,
  `STATE_*`.
- `Context`: emite `CONTEXT_TRIM` cuando `getWindow()` realmente
  recorta.
- `RuntimeStateMachine`: NO emite eventos directamente — sigue
  siendo una FSM pura. El `Runtime` la observa y traduce las
  transiciones a `STATE_CHANGE`/`STATE_SNAPSHOT`.

El test guardrail (`tests/integration/event_ownership.test.ts`)
mide el call-site de `bus.emit` mirando el `Error().stack()`. Si
hubiéramos puesto `Context` en una capa separada, el test habría
rojo: el `emit` viene de `context.ts`, no de `runtime.ts`. La matriz
tiene que ser **funcional**, no nominal — agrupa por "rol en la
ejecución" más que por nombre de clase.

## Por qué importa

Cuando alguien agregue un nuevo helper de runtime (e.g. un
`ContextManager` wrapper, un `OutputParser` audit hook, un rate
limiter), la pregunta es: ¿emite eventos, y de quién son? La
respuesta no es "tiene que extender `Runtime`" — la respuesta es
"si dispara durante la ejecución de un step, es capa Runtime".
Eso evita que cada helper nuevo tenga que pedir permiso o crear
una nueva fila en la matriz.

## Cómo lo arreglamos

ADR-010 ahora define explícitamente: "'Runtime' en la matriz es la
**runtime execution layer**, no la clase `Runtime`". Lista los
componentes que caen bajo ese owner y la regla: "cualquier clase
que el `Runtime` compone y que dispara durante step execution
tiene sus eventos bajo el runtime layer".

También agregamos al ADR un **per-event ownership map** (tabla
inversa) que lista los 27 `EventType`s del enum, quién los emite y
el estado actual (emitido / orphan-abierto). 5 huérfanos abiertos
explícitamente:

- `RUNTIME_STATUS`, `RUNTIME_ERROR`, `RUNTIME_PAUSE`,
  `RUNTIME_RESUME`: requiere métodos `pause`/`resume` en el
  Runtime que no existen hoy. Implicaría un rediseño del control
  flow.
- `AGENT_ERROR`: los throws en `resolveAgent`/`resolveModel` se
  propagan sin emit. Requeriría un try/catch en `step()` que
  emita y luego decida entre `finish(error)` o re-throw.

## Conexión con roadmap

Los 5 huérfanos abiertos son trabajo explícito para una iteración
futura. No entran en ninguna fase planeada todavía — son
"investigation needed" más que "ready to plan". El mapa per-event
del ADR-010 es ahora la single source of truth para responder
"¿quién emite X?" sin grep.

## Archivos relevantes

- `docs/adrs/010-event-ownership.md` — la matriz con la
  definición de "runtime layer" + tabla per-event
- `src/core/context/context.ts` — emite `CONTEXT_TRIM`
- `src/core/runtime/runtime.ts` — emite `STATE_*` y observa
  el state machine
- `tests/integration/event_ownership.test.ts` — guardrail que
  valida el call-site de cada `emit`
