# Agent Runtime — Roadmap

Runtime de agentes construido desde cero en TypeScript/Node.js para aprender
los fundamentos de Agent Engineering.

```
Duración estimada total: ~25-27 sesiones de desarrollo
Estado actual: 🟢 Fase 12 completada — Próximo: Fase 16 Identity system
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

| #   | Fase                               | Sesiones | Dependencias | Estado |
| --- | ---------------------------------- | -------- | ------------ | ------ |
| 0   | Scaffolding y toolchain            | ~1       | —            | ✅     |
| 1   | Sistema de tipos base              | ~1-2     | 0            | ✅     |
| 2   | Logger y utilidades                | ~1       | 1            | ✅     |
| 3   | Model Provider (Ollama)            | ~2       | 1, 2         | ✅     |
| 3b  | Model Provider (OpenAI-compatible) | ~2       | 1, 2, 3      | ✅     |
| 4   | Sistema de Tools                   | ~2-3     | 1, 2         | ✅     |
| 5   | History y Context Management       | ~1-2     | 1, 2, 3      | ✅     |
| 6   | EventBus                           | ~1-2     | 1            | ✅     |
| 7   | Agent y Execution Loop             | ~2       | 3, 4, 5, 6   | ✅     |
| 8   | Runtime + StateMachine             | ~3       | 6, 7         | ✅     |
| 9   | Component Docs                     | ~1       | 8            | ✅     |
| 10  | ConfigService                      | ~1       | 8            | ✅     |
| 11  | Guardrails tool safety             | ~1       | 4            | ✅     |
| 12  | Tool contract fixes                | ~1       | 4, 8         | ✅     |
| 13  | Output determinista (agentes)      | ~2       | 7, 8, 11     | ⬜     |
| 14  | Pipeline agentic loop              | ~2       | 13           | ⬜     |
| 15  | Observabilidad (Tracing + Metrics) | ~1-2     | 14           | ⬜     |
| 16  | Identity system (patrones)         | ~2       | 4, 12        | ✅     |
| 17  | Tool result cache                  | ~1       | 4, 8, 12     | ⬜     |
| 18  | Session management                 | ~2       | 8, 12        | ⬜     |

**Total estimado**: ~25-27 sesiones (~15 completadas, ~10-12 pendientes)

### Orden de ejecución recomendado

```
12 → 16 → 17 → 13 → 14 → 15 → 18
 │     │     │     │     │     │
 │     │     │     │     │     └─ concurrencia (última)
 │     │     │     │     └─ observabilidad (después del pipeline)
 │     │     │     └─ pipeline (necesita output determinista)
 │     │     └─ cache (support para runs largas)
 │     └─ identity system (diferenciador, no depende del pipeline)
 └─ fixes (higiene primero, desbloquea todo)
```

Las fases 16, 17, 18 son **paralelizables** después de la 12 — no dependen entre sí.

## Arquitectura objetivo

```
┌──────────────────────────────────────────────────────────────┐
│                         RUNTIME                              │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ AGENT   │  │ MODEL    │  │ TOOL     │  │ STATE        │  │
│  │         │  │          │  │ REGISTRY │  │ MANAGER      │  │
│  └────┬────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘  │
│       │             │             │               │           │
│       │             │        ┌────┴──────┐        │           │
│       │             │        │ RESULT    │        │           │
│       │             │        │ CACHE     │        │           │
│       │             │        └────┬──────┘        │           │
│  ┌────┴─────────────┴─────────────┴───────────────┴────────┐ │
│  │                     EVENTBUS                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│       │                                                      │
│  ┌────┴──────────────────────────────────────────────────┐   │
│  │             OBSERVABILITY (Tracing + Metrics)          │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
        │
        │ tools
┌───────┴───────────────────────────────────────────────────────┐
│  SYSTEM TOOLS               │  IDENTITY SYSTEM                │
│  Bash, Read, Write,         │  patterns/ — reasoning library  │
│  ListDir, Grep              │  ConsultPatternsTool            │
└─────────────────────────────┴─────────────────────────────────┘
```

## Componentes del sistema

| Componente          | Fase | Responsabilidad                                                                 | Estado |
| ------------------- | ---- | ------------------------------------------------------------------------------- | ------ |
| Agent               | 7    | Loop agente: execute(messages → response), system prompt prepend                | ✅     |
| Runtime             | 8    | Orquestar lifecycle, step manual, events, tool execution                        | ✅     |
| Model (Ollama)      | 3    | Abstracción sobre LLM vía Ollama (chat/stream, tool calling)                    | ✅     |
| Model (OpenAI)      | 3b   | Abstracción sobre LLM vía API OpenAI-compatible (chat/stream, tool calling)     | ✅     |
| Tool                | 4    | Unidad atómica de capacidad con validate() + safe() + execute()                 | ✅     |
| ToolRegistry        | 4    | Registro, búsqueda y generación de schemas para LLM                             | ✅     |
| History             | 5    | Historial de mensajes (persistente JSONL)                                       | ✅     |
| ContextManager      | 5    | Gestión de ventana de contexto (sliding window)                                 | ✅     |
| EventBus            | 6    | EventBusAdapter + FileEventStore + subscribers (Console, StatsCollector)        | ✅     |
| RuntimeStateMachine | 8    | Máquina de estados: idle→running→error, acumulación de metrics                  | ✅     |
| ExecutionContext    | 8    | Contexto inmutable por ejecución (traceId, sessionId, abortSignal)              | ✅     |
| System Tools        | 4    | BashTool, ReadFileTool, WriteFileTool, ListDirTool, GrepTool                    | ✅     |
| AgentName/System    | 7    | Enums para agentes predefinidos (Planner, Builder, Explorer, General, Reviewer) | ✅     |
| ConfigService       | 10   | Config interface + DefaultConfigService (JSON + env + defaults)                 | ✅     |
| Component Docs      | 9    | docs/core/ + docs/adapters/ (13 core + 5 adapters), skill component-docs        | ✅     |
| Guardrails          | 11   | safe() en Tool interface, patterns.ts blocklists, hook en Runtime               | ✅     |
| Tool (fixed)        | 12   | execute(args, signal?) — interface minimal, tools self-contained, abortSignal   | ✅     |
| OutputParser        | 13   | Tipos PlanOutput, ReviewOutput. System prompt fuerza JSON. Parser valida        | ⬜     |
| ReviewLoop          | 14   | Pipeline agentic reusable como ciudadano de primera clase. WORKFLOW\_\* events  | ⬜     |
| Tracer              | 15   | Creación y exportación de spans (OTLP-compatible)                               | ⬜     |
| MetricsRegistry     | 15   | Counters y histogramas operacionales                                            | ⬜     |
| PatternLibrary      | 16   | Biblioteca de perfiles de razonamiento (Identities). Ver ADR-006                | ✅     |
| ConsultPatternsTool | 16   | Tools: assume_identity + load_identity_section. Ver ADR-006                     | ✅     |
| ResultCache         | 17   | Cache de read-only tools. Invalidation en writes. Ver ADR-003                   | ⬜     |
| RuntimeFactory      | 18   | Factory de Runtimes lightweight por ejecución. Resuelve Learning 001            | ⬜     |

## Dependencias clave

```
0-8 completadas
      │
      ├──→ 11 (Guardrails) ✅
      │
      └──→ 12 (Tool contract fixes)
                │
                ├──→ 13 (Output determinista) ──→ 14 (Pipeline) ──→ 15 (Observabilidad)
                │
                ├──→ 16 (Identity system)
                ├──→ 17 (Tool result cache)
                └──→ 18 (Session management)
```

Las fases 16, 17, 18 son **paralelizables** después de la 12 — no dependen entre sí.

## Progreso

```
Fase 0  [██████████] 100% — TypeScript, oxlint, oxfmt, tsx, pnpm, tsconfig
Fase 1  [██████████] 100% — Message, Role, ToolCall, ToolResult, Model types, Provider interface
Fase 2  [██████████] 100% — ConsoleLogger, JsonlLogger
Fase 3  [██████████] 100% — Provider interface, OllamaProvider, OllamaModel, adapters
Fase 3b [██████████] 100% — OpenAI-compatible provider (OpenCode Go/Zen, OpenAI, OpenRouter)
Fase 4  [██████████] 100% — Tool interface, validate+safe+execute, BashTool, Read/Write/ListDir/Grep
Fase 5  [██████████] 100% — History, JsonlHistory, ContextManager, SlidingWindow
Fase 6  [██████████] 100% — EventBusAdapter, FileEventStore, EventHandlerRegistry, subscribers
Fase 7  [██████████] 100% — Agent interface, SimpleAgent, AgentName/System/Description enums
Fase 8  [██████████] 100% — RuntimeStateMachine, ExecutionContext, AbortSignal propagation
Fase 9  [██████████] 100% — docs/core/ + docs/adapters/ (13 core + 5 adapters), skill component-docs
Fase 10 [██████████] 100% — ConfigService (JSON file + env vars + defaults)
Fase 11 [██████████] 100% — Guardrails: safe() en Tool interface, patterns.ts blocklists, hook en Runtime
Fase 12 [██████████] 100% — Tool contract fixes: interface minimal (execute-only), tools self-contained, abortSignal propagation, AbortSignal.any en BashTool
Fase 13 [░░░░░░░░░░]   0% — Output determinista de agentes (tipos PlanOutput, ReviewOutput)
Fase 14 [░░░░░░░░░░]   0% — Pipeline agentic loop (ReviewLoop reusable, WORKFLOW_* events emitidos)
Fase 15 [░░░░░░░░░░]   0% — Observabilidad (Tracer, MetricsRegistry) — después del pipeline
Fase 16 [██████████] 100% — Identity system (Identities: PatternLibrary + ConsultPatternsTool) — ver ADR-006 (ADR-004 superseded)
Fase 17 [░░░░░░░░░░]   0% — Tool result cache (read-only tools, invalidation) — ver ADR-003
Fase 18 [░░░░░░░░░░]   0% — Session management (RuntimeFactory, concurrencia) — resuelve Learning 001
```

## ADRs

| ADR     | Título                                                 | Estado            |
| ------- | ------------------------------------------------------ | ----------------- |
| ADR-001 | Graceful Shutdown — Fire & Forget                      | Accepted          |
| ADR-002 | Provider Adapters Use Official SDKs                    | Accepted          |
| ADR-003 | Tool Result Cache for Read-Only Tools                  | Proposed          |
| ADR-004 | Identity System — Reasoning Pattern Library            | Superseded by 006 |
| ADR-005 | Tool Contract — Minimal Interface, Self-Contained Tool | Accepted          |
| ADR-006 | Identities — Swappable Reasoning Profiles              | Accepted          |

## Learnings

| Learning | Tema                                                         |
| -------- | ------------------------------------------------------------ |
| 001      | Runtime no es thread-safe para ejecución concurrente         |
| 002      | Context trimming rompe integridad de mensajes tool/assistant |

## Pendiente próxima sesión

| Prioridad | Tarea                              | Detalle                                                                           |
| --------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| 1         | **Fase 17: Tool result cache**     | Cache de read-only tools, invalidation. Ver ADR-003.                              |
| 2         | **Fase 13: Output determinista**   | Tipos PlanOutput, ReviewOutput. System prompt fuerza JSON. Parser valida esquema. |
| 3         | **Fase 14: Pipeline agentic loop** | ReviewLoop como ciudadano de primera clase. WORKFLOW\_\* events emitidos.         |
| 4         | **Test e2e real**                  | `pnpm start` con Ollama local, validar pipeline completo Plan→Build→Review.       |

_Próximo paso: Fase 17 (Tool result cache). 16 completada. Ver ADR-006._

## Investigaciones pendientes

| Tema                          | Detalle                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **ContextManager strategies** | Evaluar sliding window, hybrid summary (resumen periódico), relevance-based, role-aware. Diseñar fase de context management evolutivo |
| **Identity system evolución** | Opción B (inyección automática en system prompt) y Opción C (step del pipeline). Ver ADR-004 — evolution path                         |
| **Cache evolución**           | Checkpointing + resume para recovery en runs largas. LLM response cache para testing/replay. Ver ADR-003 — evolution path             |

## Detalle de fases pendientes

### Fase 12 (completada) — Tool contract fixes

**Decisión final**: la interface `Tool` quedó minimal — solo expone `execute(args, toolCallId, signal?)`. `parse` y `safe` viven en el concrete class (públicos para testing, pero fuera del contrato de la interface). El runtime es un dumb orchestrator; cada tool corre su propio pipeline internamente.

Diferencias con la propuesta original del ROADMAP:

- Interface sin genérico `TArgs` (TArgs vive en el concrete class).
- `validate` renombrado a `parse` — mirando la firma (`Record<string, unknown> → TArgs`) es parseo, no validación semántica.
- Las variables locales en `execute` siguen el mismo patrón: `parse()` → `parsed`, `safe()` → `safe` (autoexplicativo, sin `safetyCheck` ni similares).

**Archivos tocados:**

- `src/core/tool/tool.ts` — interface minimal
- `src/core/tool/tool_registry.ts`, `src/core/provider/provider.interface.ts` — adaptación al Tool no-genérico
- `src/core/runtime/runtime.ts:executeTools` — pasa `abortSignal`, no orquesta `validate`/`safe`
- 5 tools del sistema — extraído `run` privado, combinan `parse → safe → run` internamente
- `BashTool.run` — `AbortSignal.any([AbortSignal.timeout(timeout_ms), signal])`
- 5 archivos de tests + `step_tools.test.ts` (test de `runtime.cancel()` propagando signal)
- `docs/core/tool.md` + `.opencode/skills/tool-pattern/SKILL.md` — reflejan el nuevo contrato

### Fase 13 — Output determinista (~2 sesiones)

Los agentes son free-form hoy (`SimpleAgent` pasa un string de system prompt). Sin output determinista no se puede encadenar agentes confiablemente.

- Tipos `PlanOutput`, `ReviewOutput` por rol de agente
- System prompt fuerza formato JSON
- Parser valida esquema contra tipo esperado
- Error handling: retry con feedback si el output no parsea

### Fase 14 — Pipeline agentic loop (~2 sesiones)

- `ReviewLoop` como ciudadano de primera clase (no hardcodeado en `index.ts`)
- Emitir `WORKFLOW_*` events (ya existen en `EventType`, no se usan)
- Componer Plan→Build→Review con approval loop
- Pipeline reutilizable para otros workflows

### Fase 15 — Observabilidad (~1-2 sesiones)

- **Tracer** — spans estilo OpenTelemetry, export a JSONL
- **MetricsRegistry** — counters y histogramas operacionales
- Integración via EventBus subscribers (no tocar el runtime)
- `StatsCollector` ya existe como semilla

### Fase 16 — Identity system (~2 sesiones)

Sistema de patrones de razonamiento consultable bajo demanda. **Ver ADR-004 para el diseño completo.**

- `PatternLibrary` interface (core, cero deps)
- `FilePatternLibrary` adapter (lee `patterns/<topic>/*.md`, parsea frontmatter + secciones)
- `ConsultPatternsTool` — el agente consulta patrones via tool call
- Directorio `patterns/` con seed inicial: debugging, architecture, code-review, planning, refactoring
- Diferenciador del proyecto: patrones de RAZONAMIENTO, no de conocimiento

### Fase 17 — Tool result cache (~1 sesión)

Cache de resultados de read-only tools para runs largas. **Ver ADR-003 para el diseño completo.**

- `ResultCache<T>` interface + `InMemoryResultCache` adapter
- Integración en `runtime.ts:executeTools` — check antes de execute
- Propiedad `cacheable: boolean` en `Tool` (default false; ReadFile, ListDir, Grep = true)
- Invalidation: tools de escritura limpian cache
- Config: `enableToolCache`, `cacheTtlMs`

### Fase 18 — Session management (~2 sesiones)

Resuelve Learning 001 — Runtime no es thread-safe para concurrencia.

- `RuntimeFactory` — crea Runtimes lightweight por ejecución
- Cada Runtime tiene su propio history + contextManager + executionContext
- Infraestructura compartida: providers, tools, eventBus (singletons)
- Habilita `Promise.all(agents.map(a => loop.execute(...)))` sin corrupción de estado

## Completado en sesiones recientes

| Tarea                                | Sesión                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fase 16: Identities**              | IdentityRegistry + FileIdentityRegistry. 2 tools: assume_identity + load_identity_section. 3 seeds (senior-debugger, system-architect, security-reviewer). ADR-006. 22 integration tests + 4 wire tests |
| **Tool contract fixes**              | Interface minimal (execute-only), tools self-contained, abortSignal propagado, AbortSignal.any en BashTool, rename `validate`→`parse`                                                                   |
| **ConfigService injection refactor** | ConfigService inyectado via constructores, método `configure()` añadido                                                                                                                                 |
| **GrepTool**                         | GrepTool con recursive directory walk y guardrails                                                                                                                                                      |
| **Guardrail patterns extraídos**     | `patterns.ts` con DESTRUCTIVE_BASH, SENSITIVE_FILE, BLOCKED_SYSTEM_PREFIXES                                                                                                                             |
| **WriteFileTool protected paths**    | WriteFileTool protege paths de sistema y archivos sensibles                                                                                                                                             |
| **Tools scoped per agent**           | Removida dependencia de tools del Runtime, tools scoped por agente                                                                                                                                      |
| **Wire split en sub-wires**          | `Wire` god class partida en ProvidersWire, ToolsWire, AgentsWire, EventBusWire, etc.                                                                                                                    |
| **Context trim fix**                 | `removeOrphanedToolMessages()` — fix de orphaned tool messages (Learning 002)                                                                                                                           |
| **Events directory fix**             | `sessions/events/` se crea antes del write stream                                                                                                                                                       |
| **StatsCollector subscriber**        | Subscriber que acumula metrics de eventos                                                                                                                                                               |
| **Docs restructured**                | docs/ reorganizado en `docs/core/` y `docs/adapters/`                                                                                                                                                   |
| **Fase 11: Guardrails**              | safe() en Tool interface, BashTool blocklist, hook en Runtime                                                                                                                                           |
| **Fase 10: ConfigService**           | Config interface, DefaultConfigService con JSON file + env vars + defaults                                                                                                                              |
| **Fase 9: Component Docs**           | docs/core/ (13 archivos) + docs/adapters/ (5 archivos) + skill component-docs                                                                                                                           |
| **StateStore eliminado**             | Interfaz + adapter + tests — 0 usos en Runtime, YAGNI                                                                                                                                                   |
| **Graceful shutdown**                | `Runtime.stop()` + `AbortController.cancel()` (ADR-001)                                                                                                                                                 |
| **Session isolation**                | UUID/timestamp por ejecución, `sessions/<id>_history.jsonl` y `_events.jsonl`                                                                                                                           |
| **Fase 3b: Provider OpenAI**         | 4 adaptadores (message, tool, model, provider). SSE streaming, fetch nativo. 37 tests                                                                                                                   |
| **EventBus simplificado**            | ConsoleEventSubscriber, FileEventStore unificado, removido middleware (YAGNI)                                                                                                                           |

---

_Las decisiones de diseño se documentan en `docs/adrs/`. Los gotchas y descubrimientos en `docs/learnings/`._
