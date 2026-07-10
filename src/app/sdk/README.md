# Workflow SDK

Build multi-agent workflows with simple, declarative APIs. The `Workflow` class is the public entry point for the agent-runtime library.

```typescript
import { Workflow, AgentName } from 'agent-runtime/sdk'

const wf = new Workflow({ model: 'llama3' })
const result = await wf.run(AgentName.EXPLORER, 'Analyze src/')
```

## Quick start

```bash
npm install agent-runtime
```

```typescript
import { Workflow, AgentName } from 'agent-runtime/sdk'

const wf = new Workflow({
  model: 'llama3',
  provider: { type: 'ollama', baseUrl: 'http://localhost:11434' },
})

// Run a single agent
const result = await wf.run(AgentName.EXPLORER, 'Analyze the codebase')
if (result.ok) {
  console.log(result.output) // raw string for LLM consumption
  console.log(result.parsed) // structured, typed object (GeneralOutput here)
}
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

The return type is inferred from the agent — `wf.run(AgentName.REVIEWER, …)` returns
`WorkflowResult<ReviewOutput>` so `.parsed.issues` is type-safe.

```typescript
const result = await wf.run(AgentName.EXPLORER, 'Analyze the auth module')
if (result.ok) {
  console.log(result.output)
  console.log(result.parsed.summary)
}
```

| Parameter   | Type        | Required | Description                                  |
| ----------- | ----------- | -------- | -------------------------------------------- |
| `agentName` | `AgentName` | ✅       | Enum: `explorer`, `builder`, `planner`, etc. |
| `task`      | `string`    | ✅       | The task or question for the agent           |
| `modelId`   | `string`    | ❌       | Override the default model for this run      |

### `route(task, config)`

Classify a task and route it to the appropriate specialist agent. Uses a `classifier`
agent with a `delegate_agent` tool to analyze the task and dispatch it.

```typescript
const result = await wf.route('Review the auth module', {
  routes: { security: AgentName.REVIEWER, feature: AgentName.BUILDER },
  fallback: AgentName.EXPLORER,
})

if (result.ok) {
  console.log(result.output) // raw delegation result
  console.log(result.parsed) // RouteOutput { category, targetAgent, task, result }
  console.log(result.parsed.category)
}
```

| Config field | Type                     | Required | Description                                            |
| ------------ | ------------------------ | -------- | ------------------------------------------------------ |
| `routes`     | `Record<string, string>` | ✅       | Mapping of task categories to agent names              |
| `fallback`   | `string`                 | ✅       | Agent to use when classification is ambiguous          |
| `classifier` | `string`                 | ❌       | Custom classifier agent name (default: `'classifier'`) |
| `modelId`    | `string`                 | ❌       | Override model for this execution                      |

### `orchestrate(task, config)`

Decompose a complex task into subtasks and delegate them to worker agents. Uses an
`orchestrator` agent with a `delegate_agent` tool to plan, delegate, and synthesize
results.

```typescript
const result = await wf.orchestrate('Build a CLI tool', {
  workers: [AgentName.EXPLORER, AgentName.BUILDER, AgentName.REVIEWER],
})

if (result.ok) {
  console.log(result.output) // synthesized result
  console.log(result.parsed.finalSummary) // OrchestrationOutput
  console.log(result.parsed.subtaskResults) // each subtask result
}
```

| Config field      | Type          | Required | Description                                          |
| ----------------- | ------------- | -------- | ---------------------------------------------------- |
| `workers`         | `AgentName[]` | ✅       | List of available worker agents                      |
| `orchestrator`    | `AgentName`   | ❌       | Custom orchestrator name (default: `'orchestrator'`) |
| `maxReviewCycles` | `number`      | ❌       | Max review cycles (default: `3`)                     |
| `modelId`         | `string`      | ❌       | Override model for this execution                    |

### `parallel(tasks)`

Execute multiple tasks concurrently, each in an isolated Runtime. Fail-fast semantics —
if any task fails, remaining tasks are cancelled.

```typescript
const result = await wf.parallel([
  { agentName: AgentName.EXPLORER, task: 'Analyze src/' },
  { agentName: AgentName.BUILDER, task: 'Implement feature X' },
  { agentName: AgentName.REVIEWER, task: 'Review the design' },
])

if (result.ok) {
  console.log(result.output)
}
```

| Parameter   | Type          | Required | Description                              |
| ----------- | ------------- | -------- | ---------------------------------------- |
| `tasks`     | `AgentTask[]` | ✅       | Array of `{ agentName, task, modelId? }` |
| `agentName` | `AgentName`   | ✅       | Agent for this subtask                   |
| `task`      | `string`      | ✅       | Task for this subtask                    |
| `modelId`   | `string`      | ❌       | Override model for this specific subtask |

### `chain(steps)`

Execute a sequence of steps where each step receives the output of the previous
one as context. Step 0 uses its task as-is; step N prepends the previous output
as context for the LLM.

```typescript
const result = await wf.chain([
  { agentName: AgentName.EXPLORER, task: 'Analyze the codebase' },
  { agentName: AgentName.BUILDER, task: 'Refactor based on the analysis' },
  { agentName: AgentName.REVIEWER, task: 'Review the changes' },
])

if (result.ok) {
  console.log(result.output) // last step's output
  console.log(result.parsed) // last step's parsed output
  for (const step of result.steps) {
    console.log(`${step.agent}: ${step.output}`)
    console.log(step.parsed) // per-step structured output
  }
}
```

**Error handling**: fail-fast — if any step throws, `result.ok` is `false` and
`result.step` contains the failing index.

| Parameter | Type          | Required | Description                                       |
| --------- | ------------- | -------- | ------------------------------------------------- |
| `steps`   | `AgentTask[]` | ✅       | Ordered array of steps (same shape as `parallel`) |

## Error handling

All methods return a discriminated union — there are no thrown exceptions from the public API.

```typescript
type WorkflowResult<T> =
  | {
      ok: true
      output: string
      parsed: T
      stopReason: StopReason
      iterations: number
      durationMs: number
    }
  | { ok: false; error: string }

// Always check ok first
const result = await wf.run(AgentName.EXPLORER, 'task')
if (!result.ok) {
  console.error('Failed:', result.error)
  return
}
console.log('Output:', result.output)
console.log('Parsed:', result.parsed)
```

## Type system

The SDK exports a clean hierarchy of result types, all sharing the common
`ExecutionResult<T>` base:

```
ExecutionResult<T>            ← output, parsed, stopReason, iterations, durationMs
  ├ WorkflowResult<T>         ← + ok: true / ok: false  (run, route, orchestrate)
  ├ ChainStepResult           ← + agent, task           (per-step result in chain)
  └ ChainResult               ← + ok: true, steps[]     (chain result)
```

Use `result.parsed` for type-safe access. The type is inferred from the agent:

```typescript
const review = await wf.run(AgentName.REVIEWER, 'Review auth')
if (review.ok) {
  review.parsed.issues          // typed as ReviewOutput → issues[]
}

const route = await wf.route('security audit', { ... })
if (route.ok) {
  route.parsed.targetAgent      // typed as RouteOutput
}
```

## Predefined agents

| Agent          | Role                                             | Tools                                  | Output type           |
| -------------- | ------------------------------------------------ | -------------------------------------- | --------------------- |
| `explorer`     | Investigates codebases and discovers information | read, list, grep                       | `GeneralOutput`       |
| `builder`      | Implements solutions using available tools       | read, write, list, grep, bash          | `GeneralOutput`       |
| `planner`      | Creates structured plans and strategies          | read, list, grep                       | `PlanOutput`          |
| `reviewer`     | Evaluates work and provides structured feedback  | read, list, grep                       | `ReviewOutput`        |
| `classifier`   | Classifies tasks and routes to specialists       | delegate_agent                         | `RouteOutput`         |
| `orchestrator` | Decomposes tasks and delegates to workers        | delegate_agent, read, list, grep, bash | `OrchestrationOutput` |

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
│ parallel/    │
│ chain        │
├──────────────┤
│    Wire      │  ← Internal composition root
├──────────────┤
│ Runtime +    │  ← Execution engine
│ Agents +     │
│ Tools        │
└──────────────┘
```

The `Workflow` class composes `Wire` internally. Each method creates the appropriate
agent (dynamically for classifiers and orchestrators) and executes it via `StepLoop`
in an isolated `Runtime`.

All methods share the same execution contract — `ExecutionResult<T>` — so consumers
can handle output consistently.

See the [ADRs](../../../docs/adrs/) for detailed architectural decisions.
