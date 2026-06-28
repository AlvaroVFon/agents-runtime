# Agent Runtime — Roadmap

Runtime de agentes construido desde cero en TypeScript/Node.js para aprender
los fundamentos de Agent Engineering.

```
Duración estimada total: ~15-20 sesiones de desarrollo
Estado actual: 🟢 Fase 3b completada — Próximo: Test e2e u Observabilidad
```

## Stack

| Capa     | Tecnología                                  |
| -------- | ------------------------------------------- |
| Lenguaje | TypeScript 6.x (strict mode)                |
| Runtime  | Node.js 26+                                 |
| Modelos  | Ollama, OpenAI-compatible (OpenCode Go/Zen) |
| Testing  | Node test runner + native assert            |
| Build    | tsc (tsconfig.build.json)                   |
| Linting  | oxlint                                      |
| Format   | oxfmt                                       |

## Fases del proyecto

| #   | Fase                                | Sesiones | Dependencias | Estado |
| --- | ----------------------------------- | -------- | ------------ | ------ |
| 0   | Scaffolding y toolchain             | ~1       | —            | ✅     |
| 1   | Sistema de tipos base               | ~1-2     | 0            | ✅     |
| 2   | Logger y utilidades                 | ~1       | 1            | ✅     |
| 3   | Model Provider (Ollama)             | ~2       | 1, 2         | ✅     |
| 3b  | Model Provider (OpenAI-compatible)  | ~2       | 1, 2, 3      | ✅     |
| 4   | Sistema de Tools                    | ~2-3     | 1, 2         | ✅     |
| 5   | History y Context Management        | ~1-2     | 1, 2, 3      | ✅     |
| 6   | EventBus                            | ~1-2     | 1            | ✅     |
| 7   | Agent y Execution Loop              | ~2       | 3, 4, 5, 6   | ✅     |
| 8   | Runtime + StateMachine + StateStore | ~3       | 6, 7         | ✅     |
| 9   | Observabilidad (Tracing + Metrics)  | ~1-2     | 6            | ⬜     |
| 10  | Workflows multi-step                | ~2       | 7, 8         | ⬜     |
| 11  | Planner simple                      | ~2-3     | 10           | ⬜     |

**Total estimado**: ~15-20 sesiones

## Arquitectura objetivo

```
┌──────────────────────────────────────────────────────────────┐
│                         RUNTIME                              │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ AGENT   │  │ MODEL    │  │ TOOL     │  │ STATE        │  │
│  │         │  │          │  │ REGISTRY │  │ MANAGER      │  │
│  └────┬────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │             │             │               │           │
│  ┌────┴─────────────┴─────────────┴───────────────┴────────┐ │
│  │                     EVENTBUS                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│       │                                                      │
│  ┌────┴──────────────────────────────────────────────────┐   │
│  │             OBSERVABILITY (Tracing + Metrics)          │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

## Componentes del sistema

| Componente          | Fase | Responsabilidad                                                             | Estado |
| ------------------- | ---- | --------------------------------------------------------------------------- | ------ |
| Agent               | 7    | Loop agente: execute(prompt → messages), system prompt prepend              | ✅     |
| Runtime             | 8    | Orquestar lifecycle, step manual, events, tool execution                    | ✅     |
| Model (Ollama)      | 3    | Abstracción sobre LLM vía Ollama (chat/stream, tool calling)                | ✅     |
| Model (OpenAI)      | 3b   | Abstracción sobre LLM vía API OpenAI-compatible (chat/stream, tool calling) | ✅     |
| Tool                | 4    | Unidad atómica de capacidad con validate() + execute()                      | ✅     |
| ToolRegistry        | 4    | Registro, búsqueda y generación de schemas para LLM                         | ✅     |
| History             | 5    | Historial de mensajes (persistente JSONL)                                   | ✅     |
| ContextManager      | 5    | Gestión de ventana de contexto (sliding window)                             | ✅     |
| EventBus            | 6    | Comunicación desacoplada: emit, on, once, middleware, store                 | ✅     |
| RuntimeStateMachine | 8a   | Máquina de estados: idle→running→error, acumulación de metrics              | ✅     |
| StateStore          | 8b   | KV store con snapshot/restore, persistencia operativa                       | ✅     |
| ExecutionContext    | 8    | Contexto inmutable por ejecución (traceId, sessionId, abortSignal)          | ✅     |
| System Tools        | 4    | BashTool, ReadFileTool, WriteFileTool, ListDirTool                          | ✅     |
| AgentName/System    | 7    | Enums para agentes predefinidos (Planner, Builder, Explorer…)               | ✅     |
| Tracer              | 9    | Creación y exportación de spans                                             | ⬜     |
| WorkflowEngine      | 10   | Composición de tareas multi-step                                            | ⬜     |
| Planner             | 11   | Descomposición de objetivos en pasos                                        | ⬜     |

## Dependencias clave

```
0 → 1 → 2 ──→ 3 ──→ 5 ──→ 7 ──→ 8 ──→ 10 ──→ 11
      │     │                     │
      │     └──→ 4 ───────────────┘
      │                           │
      └──→ 6 ─────────────────────┘
            │
            └──→ 9
```

Las fases 4 (Tools) y 6 (EventBus) son **paralelizables** con la 3 (Model) después de la 2.
La fase 9 (Observability) puede comenzar justo después de la 6.

## Especificaciones detalladas

Cada fase tiene su documento en `specs/phases/`:

| Documento                                | Contenido                                     |
| ---------------------------------------- | --------------------------------------------- |
| `specs/overview.md`                      | Visión general, filosofía, stack, componentes |
| `specs/phases/00-scaffolding.md`         | Fase 0 — Toolchain y estructura               |
| `specs/phases/01-core-types.md`          | Fase 1 — Tipos e interfaces base              |
| `specs/phases/02-logger-utilities.md`    | Fase 2 — Logger y utilidades                  |
| `specs/phases/03-model-provider.md`      | Fase 3 — Model Provider (Ollama)              |
| `specs/phases/04-tool-system.md`         | Fase 4 — Sistema de Tools                     |
| `specs/phases/05-history-context.md`     | Fase 5 — History y Context Management         |
| `specs/phases/06-eventbus.md`            | Fase 6 — EventBus                             |
| `specs/phases/07-agent-loop.md`          | Fase 7 — Agent y Execution Loop               |
| `specs/phases/08-runtime-state.md`       | Fase 8 — Runtime y StateManager               |
| `specs/phases/09-observability.md`       | Fase 9 — Observabilidad                       |
| `specs/phases/10-multistep-workflows.md` | Fase 10 — Workflows multi-step                |
| `specs/phases/11-planner.md`             | Fase 11 — Planner simple                      |
| `specs/dependencies.md`                  | Matriz de dependencias entre fases            |
| `specs/acceptance.md`                    | Criterios de aceptación generales             |
| `specs/risks.md`                         | Riesgos y mitigaciones                        |
| `specs/exercises.md`                     | Ejercicios prácticos de validación            |
| `specs/study-guide.md`                   | Guía de estudio previo por fase               |

## Progreso

```
Fase 0  [██████████] 100% — TypeScript, oxlint, oxfmt, tsx, pnpm, tsconfig
Fase 1  [██████████] 100% — Message, Role, ToolCall, ToolResult, Model types, Provider interface
Fase 2  [██████████] 100% — ConsoleLogger, JsonlLogger
Fase 3  [██████████] 100% — Provider interface, OllamaProvider, OllamaModel, adapters
Fase 3b [██████████] 100% — OpenAI-compatible provider (OpenCode Go/Zen, OpenAI, OpenRouter)
Fase 4  [██████████] 100% — Tool interface, validate+execute, BashTool, Read/Write/ListDir
Fase 5  [██████████] 100% — History, JsonlHistory, ContextManager, SlidingWindow
Fase 6  [██████████] 100% — EventBusAdapter, FileEventStore, middleware, EventHandlerRegistry
Fase 7  [██████████] 100% — Agent interface, SimpleAgent, AgentName/System/Description enums
Fase 8  [██████████] 100% — RuntimeStateMachine, StateStore, ExecutionContext, AbortSignal propagation
Fase 9  [░░░░░░░░░░]   0%
Fase 10 [░░░░░░░░░░]   0%
Fase 11 [░░░░░░░░░░]   0%
```

---

_Generado con el roadmap completo. Cada fase tiene spec independiente en `specs/phases/`._

## Pendiente próxima sesión

| Prioridad | Tarea                      | Detalle                                                                                        |
| --------- | -------------------------- | ---------------------------------------------------------------------------------------------- |
| 1         | **Test e2e real**          | Probar `pnpm start` con Ollama local (`llama3.2:3b`, 3 iteraciones max)                        |
| 2         | **Test e2e OpenAI**        | Probar con `OPENAI_API_KEY` y `OPENAI_BASE_URL` configurados (OpenCode Go, OpenAI, OpenRouter) |
| 3         | **Fase 9: Observabilidad** | Tracer (spans), MetricsRegistry (counters/histograms)                                          |

_Próximo paso: test e2e real con Ollama o directamente con OpenAI-compatible._

## Completado en sesiones recientes

| Tarea                        | Sesión                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| **Graceful shutdown**        | `Runtime.stop()` + `AbortController.cancel()` (ADR-001)                               |
| **Session isolation**        | UUID por ejecución, `sessions/<uuid>_history.jsonl` y `sessions/<uuid>_events.jsonl`  |
| **Lightweight defaults**     | Modelo por defecto `llama3.2:3b`, `maxIterations: 3`                                  |
| **History logging separado** | `ConsoleLogger` para errores internos del history, datos a archivo aparte             |
| **StateStore en Runtime**    | `InMemoryStateStore` inyectado en Runtime                                             |
| **Wire class**               | `wire.ts` convertido de funciones sueltas a clase `Wire` con DI en constructor        |
| **Remove AppError**          | Eliminado `exceptions/` — abstracción prematura sin uso real                          |
| **Fase 3b: Provider OpenAI** | 4 adaptadores (message, tool, model, provider). SSE streaming, fetch nativo. 37 tests |
