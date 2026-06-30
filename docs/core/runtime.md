# Runtime

**Responsibility**: Central execution orchestrator that wires agents, models, providers, history, context, event bus, and tools together to step through a task loop.

**Role in the system**: The Runtime is the top-level coordinator. It receives an agent name and task, then drives the execution loop: resolve the agent and model, call the LLM, execute any tool calls or parse structured output, track state via `RuntimeStateMachine`, emit lifecycle events, and manage cancellation via `ExecutionContext`. The agent can be switched mid-run via `switchAgent(agentName, task)` which updates the active agent without resetting history — used by pipeline loops to chain planner, builder, and reviewer stages. Parsed output from the last step is accessible via `getParsedOutput()`. Step result handling is delegated to `handleStepResult()` which routes between tool execution and structured output parsing. Both `StepLoop` and `PlanBuildReviewLoop` depend on it.

**Identity model (ADR-012)**: The `sessionId` in `ExecutionContext` is **stable for the lifetime of the `Wire`** and is set by the wire at construction. `Runtime.start()` calls `ExecutionContext.reset()` which rotates the `traceId` (so each start cycle is a new span) but **does not change the `sessionId`**. All events emitted by the runtime during the whole wire lifecycle share the same `sessionId`; the `traceId` is what differentiates a single `Runtime.start()` cycle (a "subsession" in the event timeline). The loop layer's `workflowId` correlates across stages of a `PlanBuildReviewLoop.execute()` call.

**Dependencies**: `Context`, `EventBus`, `History`, `Model`, `Provider`, `Agent`, `Tool`, `ExecutionContext`, `RuntimeStateMachine`, `OutputStrategy`
