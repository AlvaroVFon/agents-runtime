# Learning 003: El Runtime emitía eventos pero las transiciones de agente eran invisibles

## Contexto

El `PlanBuildReviewLoop` ejecuta 3 agentes distintos en una sola llamada
a `execute()`: Planner → Builder → Reviewer, con loops de Reviewer
que pueden disparar más ciclos de Builder. Internamente, el loop
reusa el mismo `Runtime` (un solo `sessionId`, un solo `executionContext`)
y llama a `Runtime.switchAgent(agentName, task)` para cambiar el rol
activo sin resetear la historia.

## Descubrimiento

Antes de cerrar Phase 14, el `Runtime` emitía:

- `RUNTIME_START` (1 vez, con `agentName` del primer agente)
- `AGENT_STEP` (N veces, con `agentName` del agente activo)
- `RUNTIME_STOP` (1 vez)

Pero **`Runtime.switchAgent()` no emitía ningún evento**. Resultado:
en el JSONL de eventos, la línea de tiempo mostraba el primer
`AGENT_STEP` con `agentName="planner"`, después varios `AGENT_STEP`
con `agentName="builder"` sin señal de cuándo ocurrió el switch,
después `AGENT_STEP` con `agentName="reviewer"` también sin señal.

Para auditoría, debugging, o replay de sesión era imposible
responder: ¿esta iteración fue del planner o del builder? ¿El
reviewer rechazó y disparó otro ciclo del builder, o son
iteraciones del mismo builder? La línea de tiempo mezclaba las
iteraciones de los 3 agentes bajo un mismo `sessionId`.

## Por qué importa

Cuando un Loop orquesta múltiples agentes via `Runtime.switchAgent`,
la timeline del `EventBus` es la única fuente de verdad sobre
qué hizo cada agente. Sin `AGENT_SWITCH`:

- **Debugging**: no podés saber en qué punto el planner cedió al
  builder mirando el JSONL
- **Auditoría**: un run de 3 ciclos produce ~30 `AGENT_STEP`
  events; sin el switch, son 30 líneas indistinguibles mezclando
  builder y reviewer
- **Reanálisis offline**: herramientas que parsean el JSONL (e.g.
  un dashboard de TUI) no pueden renderizar la timeline
  correctamente porque no saben cuándo cambió el contexto

## Cómo lo arreglamos

Agregamos el evento `AGENT_SWITCH` al enum y al payload map, y
`Runtime.switchAgent()` ahora captura el `agentName` previo antes
de delegar al state machine y emite:

```ts
{ sessionId, from: "planner", to: "builder", task: "..." }
```

Para preservar el contrato de ownership (ADR-010), el evento se
emite desde el Runtime (no desde el Loop). El loop nunca emite
`AGENT_*`; sólo observa el `AGENT_SWITCH` para correlacionar su
propia `WORKFLOW_STEP_START` con el cambio de rol.

## Conexión con roadmap

Esto cayó dentro del trabajo de Phase 14 (cierre del pipeline
agentic). El evento se sumó al enum junto con `AGENT_START`,
`AGENT_COMPLETE` y `AGENT_ERROR` — los 5 `AGENT_*` ahora son
emitidos por el Runtime (antes 3 estaban definidos y nunca
emitidos). El guardrail test
(`tests/integration/event_ownership.test.ts`) pinea la matriz
de ownership para que un próximo PR que agregue un `AGENT_*` al
lado equivocado falle rojo.

## Archivos relevantes

- `src/core/events/types.ts` — `AGENT_SWITCH` enum + payload
- `src/core/runtime/runtime.ts:161-176` — emisión en `switchAgent()`
- `src/core/loop/plan_build_review_loop.ts` — consume el evento
  para correlacionar con `WORKFLOW_STEP_START`
- `tests/integration/event_ownership.test.ts` — guardrail
- `docs/adrs/010-event-ownership.md` — el contrato que esto
  formaliza
