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

We introduce a `delegate_agent` tool that routing agents can call to invoke another agent in an isolated Runtime execution. The tool:

1. Receives `agentName`, `task`, and optional `context`
2. Creates a fresh `Runtime` via `Wire.createRuntime()` with a new `ExecutionContext` (new `traceId`)
3. Runs the target agent via `StepLoop` in that isolated Runtime
4. Returns the agent's output as the tool result

### Tool contract

```typescript
interface DelegateAgentArgs {
  agentName: string
  task: string
  context: string
}

class DelegateAgentTool implements Tool {
  readonly name = ToolName.DELEGATE_AGENT
  readonly description = ToolDescription.DELEGATE_AGENT

  constructor(
    private readonly runtimeFactory: RuntimeFactory,
    private readonly allowedTargets: AgentName[],
  ) {}

  parse(args: Record<string, unknown>): ValidationResult<DelegateAgentArgs>
  safe(args: DelegateAgentArgs): ValidationResult<DelegateAgentArgs>

  async execute(args, toolCallId, signal?): Promise<ToolResult> {
    // parse → safe → run pipeline
  }

  private async run(args: DelegateAgentArgs, toolCallId): Promise<ToolResult> {
    const runtime = this.runtimeFactory.createRuntime()
    const loop = new StepLoop(runtime)
    const result = await loop.execute(args.agentName, args.task)
    return { toolCallId, output: result.output }
  }
}
```

### Allowed targets guard

The constructor accepts an `allowedTargets` array. When non-empty, `safe()` rejects delegation to any agent name not in the list. This provides a secondary defence layer beyond per-agent tool registration:

```typescript
// Wire composition root
tools.register(
  new DelegateAgentTool(this, [
    AgentName.CLASSIFIER,
    AgentName.ORCHESTRATOR,
    AgentName.PLANNER,
    AgentName.BUILDER,
    AgentName.EXPLORER,
    AgentName.REVIEWER,
  ]),
)
```

Every registered agent is a valid target so the classifier/orchestrator can delegate to any worker.

### Agent scoping

The tool is only registered for agents that need it — `classifier` and `orchestrator`. Worker agents (explorer, builder, reviewer, planner) never receive the tool, providing a natural recursion guard. This is enforced at the `AgentsWire` composition level:

| Agent        | Has delegate_agent | Can be delegated to |
| ------------ | :----------------: | :-----------------: |
| CLASSIFIER   |         ✅         |         ✅          |
| ORCHESTRATOR |         ✅         |         ✅          |
| PLANNER      |         ❌         |         ✅          |
| BUILDER      |         ❌         |         ✅          |
| EXPLORER     |         ❌         |         ✅          |
| REVIEWER     |         ❌         |         ✅          |

### Pipeline: parse → safe → run

The tool follows the same internal pipeline as other tools in the codebase. `parse()` coerces `Record<string, unknown>` into typed `DelegateAgentArgs` (applying the `context` default), `safe()` checks `allowedTargets`, and `run()` performs the actual I/O. This keeps `execute()` uniform across all tools and makes `parse()` and `safe()` testable in isolation.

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
- `allowedTargets` must be kept in sync with the agent roster — adding a new agent requires updating both `AgentsWire` and the delegate tool's target list

## Alternatives Considered

### Runtime.switchAgent() for all workflows

Rejected: SwitchAgent is sequential and external. It doesn't allow the agent itself to decide when to delegate, and it doesn't support the classifier pattern where the agent chooses the target.

### External workflow engine (DAG scheduler)

Rejected: Too much infrastructure for the current use case. A tool-based approach is simpler and follows the existing Tool pattern.

### Message bus between agents

Rejected: Adds an event-driven complexity layer. The tool pattern is synchronous, easier to reason about, and integrates with the existing tool execution pipeline.

## Revert

- Remove `DelegateAgentTool` class
- Remove `DELEGATE_AGENT` from `ToolName` and `ToolDescription` enums
- Remove `createRuntime()` from Wire (or keep it for parallel execution)
- Remove `DELEGATE_AGENT` from classifier and orchestrator tool lists in `AgentsWire`
- Classifier and orchestrator agents lose the ability to delegate

## Changelog

- 2026-07-10: Refined with `allowedTargets` guard, `parse/safe/run` pipeline, and explicit agent-to-tool mapping table
- 2026-07-08: Initial draft and acceptance
