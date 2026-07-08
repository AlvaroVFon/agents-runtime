# Workflow SDK

Build multi-agent workflows with simple, declarative APIs. The `Workflow` class is the public entry point for the agent-runtime library.

```typescript
import { Workflow } from 'agent-runtime'

const wf = new Workflow({ model: 'llama3' })
const result = await wf.run('explorer', 'Analyze src/')
```

## Quick start

```bash
npm install agent-runtime
```

```typescript
import { Workflow } from 'agent-runtime'

const wf = new Workflow({
  model: 'llama3',
  provider: { type: 'ollama', baseUrl: 'http://localhost:11434' },
})

// Run a single agent
const { ok, value, error } = await wf.run('explorer', 'Analyze the codebase')
if (ok) console.log(value.output)
```

## API Reference

### `new Workflow(config?)`

All configuration fields are optional. Sensible defaults are provided for everything.

| Field           | Type             | Default               | Description                                            |
| --------------- | ---------------- | --------------------- | ------------------------------------------------------ |
| `model`         | `string`         | `'deepseek-v4-flash'` | Default model for all agents                           |
| `provider`      | `ProviderConfig` | —                     | Inline provider config (type, model, baseUrl, apiKey)  |
| `configPath`    | `string`         | —                     | Path to a JSON config file (merged with inline config) |
| `maxIterations` | `number`         | `25`                  | Max iterations per agent execution                     |
| `paths`         | `PathOptions`    | —                     | Override config/sessions/identities directories        |

### `run(agentName, task, modelId?)`

Single-agent execution. The simplest workflow — runs one agent on one task.

```typescript
const result = await wf.run('explorer', 'Analyze the auth module')
if (result.ok) {
  console.log(result.value.output)
}
```

| Parameter   | Type     | Required | Description                                                                            |
| ----------- | -------- | -------- | -------------------------------------------------------------------------------------- |
| `agentName` | `string` | ✅       | One of the predefined agents (`explorer`, `builder`, `planner`, `reviewer`, `general`) |
| `task`      | `string` | ✅       | The task or question for the agent                                                     |
| `modelId`   | `string` | ❌       | Override the default model for this execution                                          |

### `route(task, config)`

Classify a task and route it to the appropriate specialist agent. Uses a `classifier` agent with a `delegate_agent` tool to analyze the task and dispatch it.

```typescript
const result = await wf.route('Review the auth module', {
  routes: {
    security: 'reviewer',
    feature: 'builder',
    architecture: 'planner',
  },
  fallback: 'explorer',
})

if (result.ok) {
  // result.value contains RouteOutput:
  // { classification, targetAgent, output }
}
```

| Config field | Type                     | Required | Description                                            |
| ------------ | ------------------------ | -------- | ------------------------------------------------------ |
| `routes`     | `Record<string, string>` | ✅       | Mapping of task categories to agent names              |
| `fallback`   | `string`                 | ✅       | Agent to use when classification is ambiguous          |
| `classifier` | `string`                 | ❌       | Custom classifier agent name (default: `'classifier'`) |
| `modelId`    | `string`                 | ❌       | Override model for this execution                      |

### `orchestrate(task, config)`

Decompose a complex task into subtasks and delegate them to worker agents. Uses an `orchestrator` agent with a `delegate_agent` tool to plan, delegate, and synthesize results.

```typescript
const result = await wf.orchestrate('Build a CLI tool', {
  workers: ['explorer', 'builder', 'reviewer'],
})

if (result.ok) {
  // result.value contains OrchestrateOutput:
  // { subtasks: [{ agent, task, output }], synthesis }
}
```

| Config field      | Type       | Required | Description                                          |
| ----------------- | ---------- | -------- | ---------------------------------------------------- |
| `workers`         | `string[]` | ✅       | List of available worker agents                      |
| `orchestrator`    | `string`   | ❌       | Custom orchestrator name (default: `'orchestrator'`) |
| `maxReviewCycles` | `number`   | ❌       | Max review cycles (default: `3`)                     |
| `modelId`         | `string`   | ❌       | Override model for this execution                    |

### `parallel(tasks)`

Execute multiple tasks concurrently, each in an isolated Runtime. Fail-fast semantics — if any task fails, remaining tasks are cancelled.

```typescript
const result = await wf.parallel([
  { agent: 'explorer', task: 'Analyze src/' },
  { agent: 'builder', task: 'Implement feature X' },
  { agent: 'reviewer', task: 'Review the design' },
])

if (result.ok) {
  // Combined output: "Task 1: ...\nTask 2: ...\nTask 3: ..."
}
```

| Parameter   | Type             | Required | Description                              |
| ----------- | ---------------- | -------- | ---------------------------------------- |
| `tasks`     | `ParallelTask[]` | ✅       | Array of `{ agentName, task, modelId? }` |
| `agentName` | `string`         | ✅       | Agent for this subtask                   |
| `task`      | `string`         | ✅       | Task for this subtask                    |
| `modelId`   | `string`         | ❌       | Override model for this specific subtask |

## Error handling

All methods return a discriminated union — there are no thrown exceptions from the public API.

```typescript
type WorkflowResult = { ok: true; value: RuntimeResult } | { ok: false; error: string }

// Always check ok first
const result = await wf.run('explorer', 'task')
if (!result.ok) {
  console.error('Failed:', result.error)
  return
}
console.log('Output:', result.value.output)
```

## Predefined agents

| Agent          | Role                                             | Tools                                  |
| -------------- | ------------------------------------------------ | -------------------------------------- |
| `explorer`     | Investigates codebases and discovers information | read, list, grep                       |
| `builder`      | Implements solutions using available tools       | write, bash, read                      |
| `planner`      | Creates structured plans and strategies          | read, list, grep                       |
| `reviewer`     | Evaluates work and provides structured feedback  | read, list, grep                       |
| `general`      | General-purpose agent                            | read, write, list, grep, bash          |
| `classifier`   | Classifies tasks and routes to specialists       | delegate_agent                         |
| `orchestrator` | Decomposes tasks and delegates to workers        | delegate_agent, read, list, grep, bash |

## Output types

Each agent produces structured JSON output:

| Agent          | Output type         | Key fields                          |
| -------------- | ------------------- | ----------------------------------- |
| `explorer`     | `GeneralOutput`     | summary, keyFindings                |
| `builder`      | `GeneralOutput`     | summary, keyFindings                |
| `planner`      | `PlanOutput`        | objective, steps[]                  |
| `reviewer`     | `ReviewOutput`      | approved, feedback, issues[]        |
| `classifier`   | `RouteOutput`       | classification, targetAgent, output |
| `orchestrator` | `OrchestrateOutput` | subtasks[], synthesis               |

## Architecture

```
┌──────────────┐
│   Consumer   │
│  import {    │
│   Workflow } │
├──────────────┤
│   Workflow   │  ← Public facade
│  run/route/  │
│ orchestrate/ │
│   parallel   │
├──────────────┤
│    Wire      │  ← Internal composition root
├──────────────┤
│ Runtime +    │  ← Execution engine
│ Agents +     │
│ Tools        │
└──────────────┘
```

The `Workflow` class composes `Wire` internally. Each method creates the appropriate agent (dynamically for classifier/orchestrator) and executes it via `StepLoop` in an isolated or shared `Runtime`.

See the [ADRs](./adrs/) for detailed architectural decisions:

- [ADR-014: Workflow SDK](./adrs/014-workflow-sdk.md) — Public facade pattern
- [ADR-015: Tool-Based Delegation](./adrs/015-tool-delegation.md) — delegate_agent tool
- [ADR-016: Agent Output Strategies](./adrs/016-agent-output-strategies.md) — Controlled outputs
