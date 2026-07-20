# Performance & Context Management Analysis — agents-runtime

> **Audit scope**: Repositorio completo (`src/core`, `src/adapters`, `src/wire`, `src/app`)  
> **Foco**: Manejo de contexto, consumo de tokens, eficiencia de llamadas LLM, I/O, memoria  
> **Fecha**: 2026-07-20  
> **Severidad**: 🔴 Crítico | 🟠 Alto | 🟡 Medio | 🟢 Bajo

---

## Resumen Ejecutivo

El runtime tiene una arquitectura hexagonal sólida y bien estructurada, pero presenta **varios puntos de mejora significativos en performance y manejo de tokens**. Los hallazgos principales:

1. **La estimación de tokens es imprecisa** (char/4), lo que hace que todo el presupuesto de contexto sea un _guess_.
2. **`SummaryContextManager` existe pero nunca se cablea** — la compresión LLM de contexto está implementada pero inactiva.
3. **No hay enforcement de presupuesto de tokens** — el runtime nunca detiene ejecución por costo/límite de tokens.
4. **Las salidas de herramientas entran al historial sin truncar** — archivos completos, outputs de bash enormes.
5. **Streaming disponible pero no usado** — cada respuesta se espera completa antes de procesar.
6. **Escrituras síncronas a disco** en cada mensaje del historial y en cada evento del bus.

---

## 1. Estimación de Tokens: CharDiv4 es Impreciso

### Hallazgo 🔴

**Archivo**: `src/core/estimator/char_div4_token_estimator.ts`

```typescript
export class CharDiv4TokenEstimator implements TokenEstimator {
  estimate(text: string): number {
    return Math.ceil(text.length / 4)
  }
}
```

**Problema**: Esta heurística es extremadamente imprecisa:

- En código fuente, 1 token ≈ 3-5 caracteres dependiendo del lenguaje
- GPT-4 (tiktoken) tokeniza diferente a Llama (SentencePiece/BPE)
- Un archivo TypeScript de 4000 chars puede ser ~1000 tokens en GPT pero ~1300 en Llama
- El error acumulado sobre 100+ mensajes en el historial puede ser del ±30-40%

**Impacto**: El `contextWindow` del modelo se convierte en un límite _aproximado_. O cortamos antes de lo necesario (desperdiciando contexto valioso) o excedemos el límite real (causando errores de API o truncamiento silencioso).

**Recomendación**:

- Usar `tiktoken` para modelos OpenAI (`cl100k_base` para GPT-4, `o200k_base` para GPT-4o)
- Para Llama, usar el tokenizer nativo via `@huggingface/transformers` o una tabla de lookup basada en BPE ranks
- Inyectar el `TokenEstimator` correcto por provider en `ProvidersWire`

---

## 2. SummaryContextManager Existe pero NO está Cableado

### Hallazgo 🟠

**Archivo**: `src/core/context/summary_context_manager.ts` (implementado)  
**Archivo**: `src/wire/history_wire.ts` (NO lo usa)

```typescript
// HistoryWire — línea 23: solo SlidingWindowContextManager
const context = new Context(history, new SlidingWindowContextManager(), this.eventBus)
```

ADR-021 documenta y justifica el `SummaryContextManager`, que comprime mensajes antiguos via LLM cuando se excede el 80% del context window. **Está implementado pero nunca se activa**.

**Impacto**: Sin compresión, el runtime pierde contexto antiguo irrecuperablemente. En sesiones multi-turno largas, información crítica (decisiones, contenido de archivos, constraints) simplemente desaparece. Esto obliga al modelo a re-leer archivos o re-descubrir información, disparando tool calls innecesarios y quemando tokens.

**Recomendación**:

1. Cablear `SummaryContextManager` como decorador en `HistoryWire`:

```typescript
const sliding = new SlidingWindowContextManager()
const contextManager = config.summaryEnabled
  ? new SummaryContextManager(sliding, summaryModel, 0.8, 4)
  : sliding
```

2. Usar un modelo barato (local) para summarización — no el mismo modelo del agente
3. Agregar `summaryEnabled` y `summaryModelId` a `Config`

**Bug adicional**: En `summary_context_manager.ts:69`, los tokens del mensaje de summary se setean a `0`. Esto hace que el resumen "no cuente" para el presupuesto, pudiendo exceder el límite real.

---

## 3. No Hay Presupuesto de Tokens ni Cost Enforcement

### Hallazgo 🔴

**Archivo**: `src/core/runtime/runtime.ts`

`StopReason.MAX_TOKENS` existe en el enum pero **nunca se usa en el código**. El único control de presupuesto es `maxIterations`:

```typescript
// línea 317 — ÚNICO check de límite
private shouldStopAtMaxIterations(): boolean {
  return this.stateMachine.getState().currentIteration >= (this.config.maxIterations ?? 25)
}
```

`accumulatedUsage` se trackea pero solo se reporta al final — nunca se usa para detener:

```typescript
// línea 280-284 — acumula usage sin verificar presupuesto
this.stateMachine.accumulateUsage(
  response.usage.promptTokens,
  response.usage.completionTokens,
  response.usage.totalTokens,
)
```

**Impacto**: Una conversación puede consumir tokens indefinidamente hasta llegar a `maxIterations` (default 15). Con modelos como GPT-4 (contexto de 128K), cada iteración puede costar ~$0.01-$0.10. Sin presupuesto, una sesión podría costar varios dólares sin que el runtime lo detenga.

**Recomendación**:

1. Agregar `maxTotalTokens` y `maxPromptTokens` a `RuntimeConfig`
2. Verificar `accumulatedUsage.totalTokens` en cada `step()` y detener con `StopReason.MAX_TOKENS`
3. Emitir warning vía evento cuando se alcanza 80% del presupuesto
4. Agregar `costBudget` con precios por modelo desde `src/core/metrics/pricing.ts`

---

## 4. Herramientas: Salidas sin Truncar Inundan el Contexto

### Hallazgo 🟠

**Archivos**: `src/adapters/tools/system/read_file_tool.ts`, `bash_tool.ts`, `grep_tool.ts`  
**Archivo**: `src/core/runtime/runtime.ts` (línea 336-348)

Cuando una herramienta se ejecuta, su salida completa entra al historial **sin ningún truncamiento**:

```typescript
// runtime.ts:343-347 — la salida completa de la herramienta va al historial
for (const tr of results) {
  this.history.add({
    role: Role.TOOL,
    toolCallId: tr.toolCallId,
    content: tr.output, // ← sin límite
  } as Message)
}
```

- `ReadFileTool`: lee archivos completos — un `package-lock.json` de 20K líneas = 80K+ tokens
- `BashTool`: buffer máximo de 1MB, pero ese output va entero al contexto
- `GrepTool`: máximo 200 resultados, pero contenido de líneas puede ser enorme

**Impacto**: Cada tool call consume tokens de contexto que podrían usarse para razonamiento. Una lectura de archivo grande puede expulsar mensajes valiosos del historial en la siguiente iteración.

**Recomendación**:

1. Agregar `maxOutputTokens` a la interfaz `Tool` como campo opcional
2. El `Runtime` (o el `Context`) debe truncar tool outputs a `maxOutputTokens` antes de agregarlos al historial
3. `ReadFileTool` debe aceptar `offset`/`limit` para lecturas parciales (ya existe capacidad de leer chunks)
4. Agregar un header de truncamiento: `[Output truncated to N tokens. Original: M tokens]`

---

## 5. Streaming Disponible Pero No Usado

### Hallazgo 🟡

**Archivos**: `src/adapters/providers/openai/model.ts:47-58`, `ollama/model.ts:48-60`  
**Archivo**: `src/core/agent/simple_agent.ts:21-25`

Ambos providers implementan `chatStream()` con soporte completo de streaming, pero `SimpleAgent` solo usa `chat()`:

```typescript
// simple_agent.ts:22-25 — solo chat(), nunca chatStream()
const response = await model.chat(
  [{ role: Role.SYSTEM, content: this.buildSystemContent() }, ...messages],
  signal ? { signal } : undefined,
)
```

**Impacto**:

- Sin streaming: toda la respuesta debe llegar antes de parsear. Con modelos lentos, esto agrega latencia percibida de 5-20s.
- Sin streaming: no se puede abortar temprano (ej: modelo empieza a alucinar)
- Sin streaming: no se puede hacer "speculative parsing" del JSON mientras llega

**Recomendación**:

1. Agregar `executeStream()` a la interfaz `Agent` que devuelva `AsyncIterable<AgentChunk>`
2. Usar streaming cuando el modelo lo soporta (`capabilities.streaming`)
3. Implementar incremental JSON parsing para detectar estructura válida antes del fin del stream
4. Permitir abortar el stream si el JSON parcial es inválido o si se detecta alucinación

---

## 6. Delegación: Contexto e Historial Compartidos

### Hallazgo 🔴

**Archivo**: `src/wire/wire.ts:127-139`
**Archivo**: `src/core/tool/delegate_agent_tool.ts:94-102`

Cuando un agente delega a otro via `DelegateAgentTool`, se crea un nuevo `Runtime` pero con **el mismo `Context`, `History`, y `EventBus`**:

```typescript
// wire.ts:127-139 — comparte context/history/eventBus entre runtimes
createRuntime(extraAgents?: Agent[]): Runtime {
  const allAgents = extraAgents ? [...this.agents, ...extraAgents] : this.agents
  const ctx = new ExecutionContext(this.runtimeConfig, this.sessionId)
  return new Runtime(
    this.providers,
    allAgents,
    this.context,    // ← MISMO contexto que el padre
    this.history,    // ← MISMO historial que el padre
    this.eventBus,   // ← MISMO event bus que el padre
    this.runtimeConfig,
    ctx,
  )
}
```

**Impacto**: Cada delegación anidada dispara múltiples iteraciones de step → model chat → tool calls, y **todas comparten el mismo historial**. En un escenario de delegación profunda (Classifier → Orchestrator → Planner → Builder), el contexto se infla exponencialmente. Además, el `context.segmentStart` se resetea en cada delegación (runtime.ts:177), lo que hace que `Context.getWindow()` incluya todo el historial acumulado, no solo el segmento relevante.

**Recomendación**:

1. Crear historiales aislados por delegación con un mecanismo de merge selectivo al retornar
2. O mantener historial compartido pero con `segmentStart` relativo que permita a cada nivel de delegación ver solo su segmento
3. Limitar profundidad de delegación (`maxDelegations`)
4. Considerar un modelo más barato para agentes de clasificación/orquestación

---

## 7. System Prompt: Reconstrucción Innecesaria

### Hallazgo 🟡

**Archivo**: `src/core/agent/simple_agent.ts:39-43`

```typescript
private buildSystemContent(): string {
  if (this.identityContext.isEmpty) {
    return this.system
  }
  return `${this.system}\n\n${this.identityContext.buildIdentityBlock()}`
}
```

Cada llamada a `execute()` reconstruye el system prompt completo. Si la identity stack no cambió (caso común), es trabajo desperdiciado.

**Recomendación**:

1. Cachear `buildSystemContent()` y usar un `dirty` flag que se active solo cuando `identityContext` cambia
2. `IdentityContext.push/pop` deberían notificar al agente que el system content está obsoleto
3. Esto ahorra string concatenation en cada step (menor pero acumulativo en sesiones largas)

---

## 8. Escrituras a Disco Síncronas en Cada Mensaje

### Hallazgo 🟡

**Archivo**: `src/adapters/history/jsonl_history.ts:54-66`
**Archivo**: `src/adapters/events/event_store.ts:23-38`

Cada `history.add()` y cada `eventBus.emit()` disparan una escritura a disco:

```typescript
// jsonl_history.ts:64-65 — write sincrónico en cada mensaje
const line = JSON.stringify(entry) + '\n'
this.getOrCreateStream().write(line)
```

```typescript
// event_store.ts:34-35 — write sincrónico en cada evento
const line = JSON.stringify(event, FileEventStore.errorSerializer) + '\n'
stream.write(line)
```

En una sesión con 100 mensajes y 500 eventos, esto son **600 escrituras a disco**. Aunque Node.js usa write streams con buffering interno, `JSON.stringify` de objetos grandes (messages con tool outputs enormes) es costoso y bloquea el event loop.

**Recomendación**:

1. `JsonlHistory`: hacer `write()` async o usar un buffer explícito que flushee cada N mensajes
2. `FileEventStore`: mismo enfoque — buffer y flush periódico
3. Considerar mover a escritura asíncrona con `fs.promises.writeFile` + append o usar `WritableStream`

---

## 9. JSON Parser: Feedback Incluye Output Crudo

### Hallazgo 🟡

**Archivo**: `src/core/agent/output/parser.ts:36-38`

```typescript
private msgNotJson(raw: string): string {
  return `Your output could not be parsed as JSON. Expected valid JSON. Output received:\n\n${raw}\n\nPlease respond with ONLY valid JSON...`
}
```

En caso de parse error, el mensaje de feedback incluye el output crudo completo. Si el modelo produjo 4000 tokens de texto libre en vez de JSON, esos 4000 tokens entran al historial como mensaje de feedback, y en la siguiente iteración el modelo los recibe DE NUEVO como parte del contexto.

**Recomendación**:

1. Truncar `raw` a 300 caracteres máximo en mensajes de feedback
2. No incluir el output original; solo describir qué falló y el formato esperado

---

## 10. Falta Caché de Prompt y Deduplicación

### Hallazgo 🟢

**Archivos**: Providers (`openai/model.ts`, `ollama/model.ts`)

No hay soporte para:

- **Prompt caching**: Anthropic y OpenAI (modelos recientes) soportan cacheo de prefijos de system prompt. El system prompt se envía idéntico en cada iteración pero se vuelve a tokenizar y facturar.
- **Deduplicación de contenido**: Dos `read_file` consecutivos del mismo archivo = contenido duplicado en historial
- **Respuestas determinísticas predecibles**: Podrían cachearse tool calls idempotentes

**Recomendación**:

1. Investigation: explorar `prompt_cache` de Anthropic / OpenAI para system prompts estáticos
2. Agregar detección de contenido duplicado en `JsonlHistory.add()` — si el último mensaje TOOL tiene el mismo `toolCallId` y contenido, no duplicar
3. Agregar opción `cache` a `Tool` interface para tool calls idempotentes

---

## 11. Context Window: Sin Caché de Resultado de Trim

### Hallazgo 🟢

**Archivo**: `src/core/context/context.ts:16-26`

```typescript
async getWindow(maxTokens: number): Promise<{ messages: Message[]; tokens: number[] }> {
  const msgs = this.history.messages.slice(this.segmentStart)
  const toks = this.history.messageTokens.slice(this.segmentStart)
  // ... siempre recalcula
  const result = await this.contextManager.trim(msgs, toks, maxTokens)
  return result
}
```

Cada step llama a `getWindow()` que hace slice de arrays y re-ejecuta el algoritmo de trimming completo. Si `maxTokens` no cambió y el historial creció poco, el resultado es casi idéntico al anterior.

**Recomendación**:

1. Cachear último resultado de trim con clave `(segmentStart, history.length, maxTokens)`
2. Invalidar caché solo cuando el historial crece significativamente (>10% más mensajes) o maxTokens cambia
3. Esto ahorra O(n) iteraciones del sliding window en cada step

---

## 12. Ollama Provider: Context Window Poco Fiable

### Hallazgo 🟡

**Archivo**: `src/adapters/providers/ollama/provider.ts:45-53`

```typescript
private parseContextWindow(info: ShowResponse): number {
  const fromModelInfo = this.findContextLength(info)  // busca en model_info
  if (fromModelInfo) return fromModelInfo
  const fromModelfile = this.parseNumCtxFromModelfile(info.parameters)  // busca en modelfile
  if (fromModelfile) return fromModelfile
  return 4096  // ← fallback arbitrario
}
```

El fallback de 4096 tokens es muy bajo para modelos modernos (Llama 3.1 soporta 128K+). Si el modelo real tiene 128K de contexto pero el runtime cree que tiene 4096, va a truncar agresivamente.

**Recomendación**:

1. Agregar un mapa de fallback similar a `model_capabilities.ts` para modelos Ollama conocidos
2. O permitir override via configuración: `ollamaContextWindows: { "llama3.1:latest": 131072 }`
3. Loguear warning cuando se usa el fallback para que el usuario sepa que es impreciso

---

## 13. Tool Calls: Sin Timeout por Tool

### Hallazgo 🟢

**Archivo**: `src/core/runtime/runtime.ts:353-387`

`executeSingleTool` pasa el `signal` del `ExecutionContext`, pero no aplica timeout propio. Solo `BashTool` implementa timeout internamente. `ReadFileTool`, `GrepTool` pueden colgarse indefinidamente leyendo archivos enormes o directorios con millones de archivos.

**Recomendación**:

1. Agregar `timeout?: number` a la interfaz `Tool`
2. El `Runtime` debe envolver `tool.execute()` con `Promise.race([tool.execute(...), timeout])`
3. O pasar un `AbortSignal` con timeout combinado en el runtime

---

## Matriz de Prioridades

| #   | Hallazgo                                    | Impacto                          | Esfuerzo | Prioridad |
| --- | ------------------------------------------- | -------------------------------- | -------- | --------- |
| 1   | Token estimator impreciso                   | Alto — presupuesto mal calculado | Medio    | 🔴 P0     |
| 2   | SummaryContextManager no cableado           | Alto — pérdida de contexto       | Bajo     | 🔴 P0     |
| 3   | Sin presupuesto de tokens                   | Crítico — costo sin control      | Medio    | 🔴 P0     |
| 4   | Tool outputs sin truncar                    | Alto — inflación de contexto     | Medio    | 🟠 P1     |
| 5   | Streaming no usado                          | Medio — latencia                 | Alto     | 🟠 P1     |
| 6   | Contexto/Historial compartido en delegación | Alto — inflación exponencial     | Alto     | 🟠 P1     |
| 7   | System prompt sin caché                     | Bajo — micro-optimización        | Bajo     | 🟡 P2     |
| 8   | Escrituras síncronas a disco                | Medio — I/O en hot path          | Medio    | 🟡 P2     |
| 9   | Feedback de parser incluye raw output       | Medio — tokens duplicados        | Bajo     | 🟡 P2     |
| 10  | Sin prompt caching                          | Bajo — ahorro de costos          | Alto     | 🟢 P3     |
| 11  | Context trim sin caché                      | Bajo — micro-optimización        | Bajo     | 🟢 P3     |
| 12  | Ollama context window fallback              | Medio — trunca de más            | Bajo     | 🟡 P2     |
| 13  | Sin timeout por tool                        | Bajo — confiabilidad             | Medio    | 🟢 P3     |

---

## Plan de Acción Recomendado

### Fase 1: Control de Costos (P0)

1. **Cablear `SummaryContextManager`** en `HistoryWire` — activar la compresión LLM (esfuerzo bajo, ganancia alta)
2. **Agregar `maxTotalTokens`** a `RuntimeConfig` y detener ejecución al alcanzarlo
3. **Reemplazar `CharDiv4TokenEstimator`** con estimadores específicos por provider

### Fase 2: Eficiencia de Contexto (P1)

4. **Truncar tool outputs** con `maxOutputTokens` configurable
5. **Aislar historial** en delegaciones profundas (o limitar visibilidad con `segmentStart` scoped)
6. **Activar streaming** en `SimpleAgent` con incremental parsing

### Fase 3: Optimizaciones (P2-P3)

7. **Bufferizar escrituras** a disco en `JsonlHistory` y `FileEventStore`
8. **Truncar feedback** del parser a 300 chars
9. **Caché de system prompt** y **caché de resultado de trim**
10. **Timeout por tool** y **mapa de context windows** para Ollama

---

## Métricas de Éxito

Después de implementar las fases, medir:

- **Token efficiency ratio**: `tokens_utiles / tokens_totales` (objetivo: >0.6)
- **Context utilization**: `tokens_en_contexto / context_window` (objetivo: 0.4-0.8)
- **Cost per task**: dólares por tarea completada
- **Latencia P95**: tiempo hasta primera respuesta útil
- **Messages until trim**: cuántos mensajes antes del primer trim (objetivo: aumentar 3x con summarization)

---

_Reporte generado por análisis estático del repositorio `agents-runtime`. No se ejecutaron pruebas de carga ni benchmarks._
