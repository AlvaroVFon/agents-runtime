# Learning 006: `ExecutionContext.reset()` rotando `sessionId` rompe la correlación padre↔subsession

## Contexto

El `Runtime` tiene un único `ExecutionContext` que vive toda la vida
del `Wire`. Cada `Runtime.start()` llama a
`this.executionContext.reset(this.config)` para rotar el `traceId`
(correcto: cada start es un span nuevo) y para resetear el
`AbortController` (correcto: cada start tiene su propia señal de
cancelación). Hasta acá todo bien.

El problema: el `reset()` también rotaba el `sessionId` con
`randomUUID()`. Esto era una decisión implícita — el código se veía
así:

```ts
private initialize(sessionId?: string): void {
  this.traceId = randomUUID()
  this.sessionId = sessionId ?? randomUUID()
}
```

Como el `Wire` no le pasaba un `sessionId` al `ExecutionContext` (lo
construía con `new ExecutionContext(runtimeConfig)`), el `??` siempre
caía al `randomUUID()`. Resultado: un sessionId random NUEVO en cada
`start()`.

## Descubrimiento

El usuario reportó "muchísimos archivos en `sessions/`" y "creo
estamos generando uno por cada subsession". El diagnóstico reveló dos
problemas distintos:

1. **El archivo `events.jsonl` en sí mismo**: uno por `Wire` boot
   (correcto). No era "uno por subsession" — el usuario estaba
   viendo la acumulación natural de muchos boots.

2. **Dentro del archivo**: cada `AGENT_START`/`AGENT_SWITCH` tenía
   un `sessionId` distinto en `metadata`, aunque el archivo
   compartiera nombre. Esto pasaba porque cada `start()` generaba
   un nuevo sessionId.

El segundo problema era un foot-gun. La intuición del usuario era
razonable: si cada "subsession" tiene un id distinto, ¿no deberían
ser archivos distintos? Pero la respuesta correcta era la opuesta:
el sessionId del padre es el estable, el traceId es el que rota por
subsession. Mezclar los dos rompe la correlación.

## Por qué importa

Tres cosas se rompían con la rotación:

- **`inspect <sessionId>`**: cargaba el archivo por nombre, pero
  dentro los eventos tenían ids distintos. El usuario no podía
  filtrar por "el sessionId del archivo" porque no era un valor
  consistente.

- **Correlación entre layers**: `PlanBuildReviewLoop` lee
  `Runtime.getSessionId()` para embeber el id en sus
  `WORKFLOW_*` events. Con la rotación, el id que recibía el loop
  cambiaba entre `start()` y `switchAgent()`. Si el loop quería
  correlacionar un `WORKFLOW_STEP_START` con el `Runtime` que lo
  emitió, el id que tenía guardado no coincidía.

- **Reanálisis offline**: una herramienta que parsea el JSONL
  (futuro dashboard, TUI, exporter) y agrupa por `sessionId` no
  podía reconstruir el timeline — cada stage aparecía como un
  "session" distinto.

## Cómo lo arreglamos

Dos cambios en lockstep:

1. **`ExecutionContext.sessionId` pasa a `readonly`**, seteado una
   vez en el constructor. El `Wire` ahora lo inyecta:
   `new ExecutionContext(runtimeConfig, this.sessionId)`. El
   `reset()` ya no acepta ni rota el sessionId.

2. **`traceId` queda como la unidad de subsession**. Es lo que
   `reset()` rota. El filtro `inspect --trace <id>` ya usa este
   mecanismo — sin cambios, solo que ahora el contrato está
   documentado.

El test
`tests/core/runtime/session_id_stability.test.ts` pinea la
propiedad: dado un `ExecutionContext` con un sessionId fijo, todos
los eventos emitidos a través de un `Runtime` durante un
`start()` → `switchAgent()` → `finish()` comparten ese sessionId.

## Conexión con roadmap

Esto cayó en el cleanup de la fase de "session management" (Phase
18 en ROADMAP.md). El "stable sessionId" es la mitad del gap
(STRATEGY §1.5) — la otra mitad sigue abierta: aceptar un
`sessionId` del caller en `WireConfig`, exponer
`Wire.replaySession(id)` para leer una sesión previa, y un comando
`list-sessions` para enumerarlas.

## Archivos relevantes

- `src/core/runtime/execution_context.ts` — `sessionId` readonly,
  `reset()` ya no lo rota
- `src/wire/wire.ts` — pasa el sessionId al ExecutionContext
- `tests/core/runtime/execution_context.test.ts` — `reset()` no
  cambia el sessionId
- `tests/core/runtime/session_id_stability.test.ts` — el guardrail
  end-to-end
- `docs/adrs/012-session-id-stability.md` — la decisión
