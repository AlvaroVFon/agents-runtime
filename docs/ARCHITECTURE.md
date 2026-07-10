# Architecture

This document expands on the README's architecture diagram with three
detailed Mermaid views: the layered architecture, the step flow, and
the Identity system.

## 1. Layered architecture

The runtime is organized as concentric rings. The **runtime** sits at
the center. The **wiring layer** (composition root) connects
infrastructure concerns (config, sessions, history, events) to the
runtime. **Adapters** implement the ports. **Core** defines the
contracts. **Application** (`src/app/`) is the outermost layer —
the CLI that drives the core.

```mermaid
flowchart TB
    subgraph CLI["CLI entry — src/index.ts"]
        Entry[agent-runtime<br/>shebang + CliProgram.parse]
    end

    subgraph App["Application layer — src/app/cli/"]
        Program[CliProgram]
        Fmt[ResultFormatter]
        Run[RunCommand]
        Pipeline[PipelineCommand]
    end

    subgraph Wire["Composition root — src/wire/"]
        WireMain[Wire]
        ProvidersWire
        ToolsWire
        AgentsWire
        EventBusWire
        HistoryWire
        SessionWire
        IdentitiesWire
    end

    subgraph Core["Ports + transversal — src/core/"]
        Runtime[Runtime<br/>state machine]
        Loop[Loop]
        Agent[Agent]
        Model[Model]
        Provider[Provider]
        Tool[Tool]
        Registry[Tool/Agent/Provider<br/>Registries]
        EventBus[EventBus]
        History[History]
        Context[Context + Manager]
        Config[ConfigService]
        Identity[IdentityRegistry]
    end

    subgraph Adapters["Concrete implementations — src/adapters/"]
        SimpleAgent[SimpleAgent]
        Ollama[OllamaModel/Provider]
        OpenAI[OpenAI Model/Provider]
        Bash[BashTool]
        Read[ReadFileTool]
        Write[WriteFileTool]
        List[ListDirTool]
        Grep[GrepTool]
        JsonlHist[JsonlHistory]
        FileStore[FileEventStore]
        FileId[FileIdentityRegistry]
        Console[ConsoleLogger]
        Step[StepLoop]
    end

    Entry --> Program
    Program --> Run
    Program --> Pipeline
    Program --> Fmt

    Run --> WireMain
    Pipeline --> WireMain
    WireMain --> ProvidersWire
    WireMain --> ToolsWire
    WireMain --> AgentsWire
    WireMain --> EventBusWire
    WireMain --> HistoryWire
    WireMain --> SessionWire
    WireMain --> IdentitiesWire
    WireMain --> Runtime
    WireMain --> Config

    ProvidersWire --> Provider
    ToolsWire --> Tool
    AgentsWire --> Agent
    EventBusWire --> EventBus
    HistoryWire --> History
    HistoryWire --> Context
    IdentitiesWire --> Identity

    Step --> Loop
    Loop --> Runtime
    Runtime --> Registry
    Runtime --> EventBus

    SimpleAgent --> Agent
    Ollama --> Provider
    Ollama --> Model
    OpenAI --> Provider
    OpenAI --> Model
    Bash --> Tool
    Read --> Tool
    Write --> Tool
    List --> Tool
    Grep --> Tool
    JsonlHist --> History
    FileStore --> EventBus
    FileId --> Identity
    Console --> EventBus
```

### Layer rules

- **`core/`** owns the contracts. No infrastructure imports allowed —
  only types from `node:` and from inside `core/`.
- **`adapters/`** implements the contracts. May import any adapter and
  any core type. May not import from `wire/`.
- **`wire/`** is the composition root. May import from any layer.
  Nothing imports from `wire/`.
- **`app/`** is the application layer. Imports from `wire/` and
  `core/`. Owns the user-facing interface (CLI, future TUI, etc.).
- **`src/index.ts`** is the thin entry point. Uses `#!/usr/bin/env -S node
--import tsx/esm` as shebang so the binary works via `bin` field in
  `package.json`. The `bin` field points to the source file (`./src/index.ts`) —
  tsx handles transpilation and path alias resolution at runtime.

These rules are not enforced by tooling — they're enforced by review
and the architectural decisions captured in the ADRs.

## 2. Step flow

A single step in the StepLoop looks like this. The runtime is a dumb
orchestrator; each tool runs its own internal pipeline
(`parse → safe → run`).

```mermaid
sequenceDiagram
    participant Loop as StepLoop
    participant RT as Runtime
    participant State as StateMachine
    participant Bus as EventBus
    participant Ctx as Context
    participant Agent as Agent
    participant Model as Model
    participant Tools as Tool(s)

    Loop->>RT: start(agent, task, model)
    RT->>State: IDLE → RUNNING
    RT->>Bus: emit RUNTIME_START

    Loop->>RT: step()
    RT->>Bus: emit AGENT_STEP
    RT->>Ctx: getWindow()
    Ctx-->>RT: messages[]
    RT->>Agent: execute(messages, model)
    Agent->>Model: chat(messages + system)
    Model-->>Agent: ModelResponse
    Agent-->>RT: ModelResponse

    alt finishReason = TOOL_CALLS
        RT->>Bus: emit TOOL_START (per call)
        par parallel tool execution
            RT->>Tools: execute(args, signal)
            Tools-->>RT: ToolResult
        end
        RT->>Bus: emit TOOL_COMPLETE
        RT->>Ctx: addAndWindow(toolResults)
        RT-->>Loop: shouldContinue = true
    else finishReason = STOP / LENGTH / ERROR
        RT->>Ctx: addAndWindow(assistant)
        RT-->>Loop: shouldContinue = false
    end

    Loop->>RT: finish(stopReason, output)
    RT->>State: RUNNING → FINISHED
    RT->>Bus: emit RUNTIME_STOP
    RT-->>Loop: RuntimeResult
```

Key properties:

- **Abort signal propagation**: the runtime's `ExecutionContext` carries
  an `AbortSignal` that flows to every tool call. `BashTool` combines
  it with a per-call timeout via `AbortSignal.any([...])`.
- **Parallel tool execution**: tool calls in a single step run in
  parallel; the result list is preserved in the order returned by the
  model.
- **Context integrity**: orphaned tool messages (results without a
  matching assistant call) are removed by
  `removeOrphanedToolMessages()` before the next step. See
  [`docs/learnings/002-context-trim-tool-integrity.md`](learnings/002-context-trim-tool-integrity.md).

## 3. Identity system

The Identity system is the project's differentiator. It's a layered
catalog of reasoning profiles that the agent discovers and assumes
autonomously.

```mermaid
flowchart TB
    subgraph Bootstrap
        Wire[IdentitiesWire]
        Reg[FileIdentityRegistry]
        IC[IdentityContext]
        Cat[buildCatalogSync]
    end

    subgraph FS["identities/ directory"]
        JSON[identity.json<br/>name, tagline, description,<br/>roleAffinity]
        Sections[principles/<br/>anti-patterns/<br/>examples/<br/>references/]
    end

    subgraph Runtime
        Sys[Agent system prompt]
        Agent
    end

    Wire --> Reg
    Wire --> IC
    Reg --> FS
    Wire --> Cat
    Cat -->|taglines| Sys

    Agent -->|call push_identity{name}| Push[push_identity]
    Push -->|load profile| Reg
    Push -->|push onto| IC
    Reg -->|identity.json + section list| Agent
    IC -->|active identity| Agent

    Agent -->|call pop_identity| Pop[pop_identity]
    Pop -->|pop from| IC
    IC -->|reverted stack| Agent

    Agent -->|call load_identity_section{name,section}| LIS[load_identity_section]
    LIS -->|load section| Reg
    Reg -->|markdown content| Agent
```

### How it differs from a static system prompt

| Approach                    | What it encodes             | When it loads                |
| --------------------------- | --------------------------- | ---------------------------- |
| **System prompt**           | WHO the agent is            | Always, at startup           |
| **Prompt template**         | WHAT to say in a response   | Per task                     |
| **RAG / knowledge base**    | WHAT to know about a domain | On demand, by similarity     |
| **Identity (this project)** | HOW to reason within a role | On demand, by agent decision |

The agent operates with both: the static system prompt provides its
**role** (builder, reviewer, etc.), and the assumed identity provides
the **reasoning strategy** (hypothesis-driven debugger, tradeoff
analyst, threat modeler).

### Why this matters

Most "expert prompting" lives in the system prompt. A `senior-debugger`
system prompt has to encode all the reasoning frameworks inline, which
is verbose and wastes context tokens even when the task is trivial.
With identities, the agent pulls only the sections it needs, when it
needs them, and the reasoning frameworks stay version-controlled as
markdown files that humans can read and improve.

See [`docs/adrs/006-identities.md`](adrs/006-identities.md) for the
full design rationale and the alternatives that were considered.
