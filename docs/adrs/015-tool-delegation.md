# ADR-015: Tool-Based Agent Delegation — delegate_agent Tool

## Status

Accepted

## Context

Multi-agent workflows require one agent to invoke another. Before this ADR, the only mechanism was `Runtime.switchAgent()`, used by `PlanBuildReviewLoop` to switch between planner → builder → reviewer within a single Runtime execution. This approach has limitations:

- Only one agent is active at a time within a Runtime
- The orchestrating code (the Loop) must manage agent switching externally
- There is no way for an agent itself to decide when to invoke another agent
- Parallel or dynamic delegation patterns are impossible

We needed a delegation mechanism that lets agents autonomously invoke other agents based on their own reasoning, without the orchestrator code managing the flow.

## Decision

We introduce a `delegate_agent` tool that any agent can call to invoke another agent in an isolated Runtime execution. The tool:

1. Receives `agentName`, `task`, and optional `context`
2. Creates a fresh `Runtime` via `Wire.createRuntime()` with a new `ExecutionContext` (new `traceId`)
3. Runs the target agent via `StepLoop` in that isolated Runtime
4. Returns the agent's output as the tool result

### Tool contract

```typescript
class DelegateAgentTool implements Tool {
  readonly name = 'delegate_agent'
  readonly description = 'Delegate a subtask to a specialist agent'
  
  async execute(args, toolCallId, signal?): Promise<ToolResult> {
    const runtime = this.runtimeFactory.createRuntime()
    const loop = new StepLoop(runtime)
    const result = await loop.execute(args.agentName, args.task)
    return { toolCallId, output: result.output }
  }
}
```

### Agent scoping

The tool is only registered for agents that need it — `classifier` and `orchestrator`. Worker agents (explorer, builder, reviewer, planner) never receive the tool, providing a natural recursion guard.

### Runtime isolation

Each delegation creates a new `Runtime` via `Wire.createRuntime()`. The new Runtime shares providers, agents, context, and history instances but gets a fresh `ExecutionContext` (new `traceId` and `AbortController`). This ensures:

- Independent cancellation scope
- Per-delegation traceId for observability
- No state leakage between delegations

## Consequences

### Positive

- Agents can autonomously decide when to delegate — the orchestrator code becomes a thin shell
- Isolated Runtimes prevent state corruption between delegations
- Natural recursion guard via per-agent tool scoping
- Parallel execution is possible by creating multiple isolated Runtimes

### Negative

- Overhead of creating a new Runtime per delegation (acceptable for LLM-bound workloads where model calls dominate latency)
- Tool availability depends on correct per-agent registration — a misconfigured agent could leak the tool to workers
- Shared `providers`/`agents` instances mean provider config changes affect all delegations

## Alternatives Considered

### Runtime.switchAgent() for all workflows

Rejected: SwitchAgent is sequential and external. It doesn't allow the agent itself to decide when to delegate, and it doesn't support the classifier pattern where the agent chooses the target.

### External workflow engine (DAG scheduler)

Rejected: Too much infrastructure for the current use case. A tool-based approach is simpler and follows the existing Tool pattern.

### Message bus between agents

Rejected: Adds an event-driven complexity layer. The tool pattern is synchronous, easier to reason about, and integrates with the existing tool execution pipeline.

## Revert

- Remove `DelegateAgentTool` class
- Remove `DELEGATE_AGENT` from `ToolName` enum
- Remove `createRuntime()` from Wire (or keep it for parallel execution)
- Classifier and orchestrator agents lose the ability to delegate

## Changelog

- 2026-07-08: Initial draft and acceptance
