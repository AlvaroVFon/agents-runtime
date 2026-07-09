# ADR-020: Parsed Output and ExecutionResult — Type-Safe SDK Results

## Status

Accepted

## Context

The Workflow SDK (ADR-014) exposed a single `WorkflowResult` type whose `output`
field was a raw string — the serialized JSON of the agent's parsed output.
Consumers who needed structured access had to `JSON.parse(result.output)` and
cast to `unknown`, losing all type safety.

At the same time, new execution modes were being added to the SDK (chain,
parallel) that produced result shapes similar to `WorkflowResult` but with
additional fields (agent, task, steps). Each result type duplicated the common
fields (output, stopReason, iterations, durationMs) independently.

## Decision

### 1. Add `parsed` field to every successful result

Every result type now includes a `parsed` field containing the structured,
already-parsed output object. The type is generic:

```typescript
type WorkflowResult<T extends AgentOutput = AgentOutput> =
  | ({ ok: true } & ExecutionResult<T>)
  | { ok: false; error: string }
```

### 2. Extract `ExecutionResult<T>` as a shared base

```typescript
interface ExecutionResult<T extends AgentOutput = AgentOutput> {
  output: string // raw string, for LLM prompts / logs
  parsed: T // structured object, for type-safe access
  stopReason: StopReason
  iterations: number
  durationMs: number
}
```

All result types inherit from it:

- `WorkflowResult<T>` — `{ ok: true } & ExecutionResult<T>`
- `ChainStepResult` — `extends ExecutionResult` + `agent` + `task`
- `ChainResult` — `{ ok: true; steps[] } & ExecutionResult`

### 3. Agent-to-type mapping via `OutputByAgent`

```typescript
type OutputByAgent = {
  [AgentName.REVIEWER]: ReviewOutput
  [AgentName.BUILDER]: GeneralOutput
  // etc.
}
```

`Workflow.run()` uses this to infer the return type:

```typescript
async run<A extends AgentName>(agentName: A, …): Promise<WorkflowResult<OutputByAgent[A]>>
```

So `wf.run(AgentName.REVIEWER, …)` returns `WorkflowResult<ReviewOutput>` and
`.parsed.issues` is type-safe without casting.

### 4. Types extracted to dedicated file

All public types moved from `workflow.ts` to `types.ts` so consumers can import
contracts without pulling in the implementation.

## Consequences

**Positive:**

- Consumers get type-safe `.parsed` access without manual parsing
- `ExecutionResult` eliminates field duplication across result types
- `run()` return type is inferred per-agent, not a union of all possibilities
- Non-breaking — `output: string` remains unchanged; `parsed` is additive
- `chain()` and `parallel()` use the same base shape as `run()`

**Negative:**

- Generic types slightly increase SDK compilation complexity
- `OutputByAgent` must be kept in sync if new agents or output kinds are added

## Related

- ADR-014: Workflow SDK — Public facade pattern
- ADR-016: Agent Output Strategies — OutputKind per agent
- ADR-019: Delegate Output Contracts — RouteOutput / OrchestrationOutput
