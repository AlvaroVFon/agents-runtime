# Learning 005: La observabilidad es aditiva al bus — no requiere reescribirlo

## Contexto

Phase 15 pedía agregar tracing y métricas al runtime sin romper el contrato del bus ni la suite de tests que congeló la matriz de ownership de eventos (ADR-010).

Tres opciones reales:

1. Adoptar OpenTelemetry SDK completo
2. Construir puertos `Tracer` y `Metrics` in-house con adapters in-memory + persistencia JSONL
3. Extender el bus para que lleve spans y métricas inline

## Descubrimiento

La opción 2 es la correcta porque el bus **ya tenía** lo necesario:

- Cada evento ya lleva un `spanId` único en `metadata`. Agregar `parentSpanId` (un campo opcional) a `EventMetadata` da al bus un mecanismo de correlación jerárquica sin tocar el contrato del bus ni los subscribers existentes.
- `Logger` ya tiene `child()`. `Tracer.childContext(span)` sigue la misma forma: devuelve un `EventContext` que el caller pasa a `bus.emit()` y el evento emitido queda correlacionado al span padre.
- JSONL es el formato de persistencia existente. OTel habla OTLP, que requeriría un segundo decoder. JSONL es human-readable y el comando `inspect` ya lo lee.
- `MetricsCollector` reemplaza al `StatsCollector` anterior y usa el puerto `Logger` en vez de `console.log`, cerrando la inconsistencia abierta de ADR-010 ("subscribers son puros").
- El cost tracking cae en el mismo cambio: `MODEL_RESPONSE` gana un campo `usage` (que los providers ya populean); la tabla `pricing` mapea `modelId` a USD por millón de tokens.

## Implicaciones

- **Cero dependencias nuevas** en `package.json`. La superficie de observabilidad son los mismos primitivos que el runtime ya usa: `EventBus`, `Logger`, JSONL, `fs` standard.
- **Contrato del bus intacto** para emisores de eventos. El bus es un passthrough. Los spans son opt-in.
- **Single source of truth**: `events.jsonl` sigue siendo la línea de tiempo. Trazas y métricas son derivables de ella, y el CLI `inspect` lo confirma.
- **Camino a OTel**: los puertos `Tracer` y `Metrics` son suficientes para conectar un exporter OTel después sin cambiar call sites. Un adapter `OtelTracer` que wrappee `NodeTracerProvider` encajaría al lado de `InMemoryTracer`.

## Conexión con roadmap

Phase 15. El bus quedó estrictamente aditivo (`parentSpanId?: string` opcional en `EventMetadata` y `EventContext`). ADR-011 documenta la decisión completa.

## Archivos relevantes

- `src/core/tracing/tracer_interface.ts` — puerto Tracer
- `src/core/metrics/metrics_interface.ts` — puerto Metrics
- `src/core/metrics/pricing.ts` — tabla de costos
- `src/adapters/tracing/in_memory_tracer.ts` — adapter in-memory + flush a JSONL
- `src/adapters/metrics/in_memory_metrics.ts` — adapter in-memory + flush a JSONL
- `src/adapters/events/subscribers/metrics_collector_subscriber.ts` — subscriber que traduce eventos a métricas
- `src/app/cli/commands/inspect.ts` — CLI post-mortem
- `docs/adrs/011-tracing-and-metrics.md` — la decisión arquitectónica
