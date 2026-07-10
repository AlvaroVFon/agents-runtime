# ADR-019: Delegate Output Contracts — Structured Routing and Orchestration Results

## Status

Accepted

## Context

ADR-016 defined `ROUTE` and `ORCHESTRATE` output kinds for the classifier and orchestrator agents, giving them structured JSON outputs instead of `GeneralOutput`. ADR-017 removed them, arguing that delegation is tool-based (the `delegate_agent` tool handles the work) and therefore an output contract adds no value.

In practice, the classifier and orchestrator agents DO produce meaningful results that should be captured:

- A **classifier** receives a task, decides which route it matches, delegates to the target agent, and gets back a result. Its final output documents: what category it chose, which agent it delegated to, what the original task was, and what the delegate returned.
- An **orchestrator** breaks a complex task into subtasks, delegates each to a worker, collects results, and synthesizes them. Its final output documents: the overall objective, each subtask with agent and result, and the synthesized conclusion.

Using `GeneralOutput` (`summary` + optional `keyFindings`) for both roles discards structured information and forces consumers to parse unstructured text.

## Decision

We restore the specialized output kinds (reversing the relevant part of ADR-017) with the following concrete shapes:

### OutputKind.ROUTE — RouteOutput

```typescript
interface RouteOutput extends AgentOutput {
  category: string // The route category the task was classified as
  targetAgent: string // The agent delegated to
  task: string // The original task that was routed
  result: string // The result returned by the delegate agent
}
```

Validated by `RouteOutputStrategy`: all four fields are required non-empty strings.

### OutputKind.ORCHESTRATION — OrchestrationOutput

```typescript
interface OrchestrationOutput extends AgentOutput {
  objective: string // The original complex task objective
  subtaskResults: Array<{
    agent: string // The worker agent that executed this subtask
    task: string // The subtask description
    result: string // The result returned by the worker
  }>
  finalSummary: string // Synthesized result from all subtask outcomes
}
```

Validated by `OrchestrationOutputStrategy`: `objective` and `finalSummary` are required strings; `subtaskResults` is a required non-empty array.

### Registration

Both strategies are registered in `OutputStrategiesRegistry` alongside the existing `PLAN`, `REVIEW`, and `GENERAL` strategies.

The `AGENT_OUTPUT_KIND` mapping in `agent_types.ts` maps `CLASSIFIER → OutputKind.ROUTE` and `ORCHESTRATOR → OutputKind.ORCHESTRATION`. Both agents are pre-registered in `AgentsWire` with their specialized output kinds and the `delegate_agent` tool. The SDK's `Workflow.route()` and `Workflow.orchestrate()` methods no longer construct ad-hoc agents — they use the registered instances directly and prepend the route/worker context to the task string.

## Consequences

### Positive

- Consumers of `Workflow.route()` get structured `RouteOutput` with category, target agent, task, and result — no string parsing needed
- Consumers of `Workflow.orchestrate()` get structured `OrchestrationOutput` with per-subtask results and a final synthesis
- Validation catches malformed outputs early (missing fields, wrong types)
- System prompts include field-level format instructions, improving LLM output reliability
- The output contract documents what each meta-agent actually produced, making the SDK's return value self-describing

### Negative

- Adding a new output kind requires updating `OutputKind` enum, creating types, implementing a strategy, and registering it — more ceremony than using `GENERAL`
- `AGENT_OUTPUT_KIND` mapping must stay in sync when agents are added
- Reverses a decision from ADR-017, adding churn to the ADR history

## Alternatives Considered

### Keep GENERAL for both agents

Rejected: Forces consumers to parse unstructured text from `summary`. The classifier and orchestrator produce distinct structured data that `GeneralOutput` cannot represent without convention-based string encoding.

### Single flexible type with optional fields

Rejected: Optional fields defeat the purpose of validation. Consumers cannot rely on any field being present without runtime checks.

## Revert

- Remove `ROUTE` and `ORCHESTRATION` from `OutputKind` enum
- Remove `RouteOutput` and `OrchestrationOutput` types from `types.ts`
- Delete `RouteOutputStrategy` and `OrchestrateOutputStrategy`
- Remove their registration from `OutputStrategiesRegistry`
- Remove CLASSIFIER and ORCHESTRATOR from `AgentsWire`
- Revert `AGENT_OUTPUT_KIND[CLASSIFIER]` and `AGENT_OUTPUT_KIND[ORCHESTRATOR]` to `OutputKind.GENERAL`

## Changelog

- 2026-07-10: Updated registration — agents are now pre-registered in `AgentsWire`; SDK uses them directly instead of constructing ad-hoc agents
- 2026-07-09: Initial draft and acceptance
