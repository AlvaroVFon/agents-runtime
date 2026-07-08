# ADR-016: Agent Output Strategies — Controlled Predictable Outputs

## Status

Accepted

## Context

Each agent in the runtime produces structured JSON output that is parsed via an `OutputStrategy`. The existing output kinds (`PLAN`, `REVIEW`, `GENERAL`) map to specific output shapes (`PlanOutput`, `ReviewOutput`, `GeneralOutput`).

When we introduced the `classifier` and `orchestrator` agents, they were assigned `OutputKind.GENERAL`, which produces a `GeneralOutput` with only `summary` and optional `keyFindings`. This output shape does not represent what these agents actually do:

- A classifier decides on a classification, target agent, and captures the delegated result
- An orchestrator breaks work into subtasks, delegates each, and synthesizes results

Using `GeneralOutput` for both loses semantic meaning and forces consumers to parse unstructured text from the `summary` field.

## Decision

We extend the output strategy system with two new output kinds and their corresponding output types:

### New Output Kinds

| OutputKind    | Output Type         | Agent        | Fields                                         |
| ------------- | ------------------- | ------------ | ---------------------------------------------- |
| `ROUTE`       | `RouteOutput`       | classifier   | reasoning, classification, targetAgent, output |
| `ORCHESTRATE` | `OrchestrateOutput` | orchestrator | reasoning, subtasks[], synthesis               |

### RouteOutput

```typescript
interface RouteOutput extends AgentOutput {
  classification: string // The category the task was classified as
  targetAgent: string // The agent the task was delegated to
  output: string // The result returned by the target agent
}
```

### OrchestrateOutput

```typescript
interface OrchestrateOutput extends AgentOutput {
  subtasks: Array<{
    agent: string // The worker agent that handled this subtask
    task: string // The subtask description
    output: string // The result returned by the worker
  }>
  synthesis: string // Combined final output from all subtasks
}
```

Each new kind has its own `OutputStrategy` implementation that:

- Provides `formatInstructions()` for the agent's system prompt (telling the LLM what JSON shape to produce)
- Validates the parsed output with `validate()`, returning missing field names

## Consequences

### Positive

- Consumers of `Workflow.route()` get structured `RouteOutput` with classification, target agent, and result — no string parsing needed
- Consumers of `Workflow.orchestrate()` get structured `OrchestrateOutput` with per-subtask results and a synthesis — no string parsing needed
- The system prompt includes field-level format instructions for each output kind, improving LLM output reliability
- Validation catches malformed outputs early

### Negative

- Adding new output kinds requires updating `OutputKind` enum, creating types, implementing a strategy, and registering it — more ceremony than using `GENERAL`
- Existing `AGENT_OUTPUT_KIND` mappings must be kept in sync with `OutputKind` enum when agents are added

## Alternatives Considered

### Keep GENERAL for all agents

Rejected: Forces consumers to parse unstructured text from `summary`. The whole point of the output strategy system is to provide structured, predictable outputs per agent role.

### Single flexible output type with optional fields

Rejected: Optional fields defeat the purpose of validation. Consumers can't rely on any field being present without runtime checks.

## Revert

- Remove `ROUTE` and `ORCHESTRATE` from `OutputKind` enum
- Remove `RouteOutput` and `OrchestrateOutput` types
- Remove the two strategies from `OutputStrategiesRegistry`
- Revert `AGENT_OUTPUT_KIND[CLASSIFIER]` and `AGENT_OUTPUT_KIND[ORCHESTRATOR]` back to `OutputKind.GENERAL`

## Changelog

- 2026-07-08: Initial draft and acceptance
