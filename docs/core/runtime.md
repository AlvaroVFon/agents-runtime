# Runtime

**Responsibility**: Central execution orchestrator that wires agents, models, providers, history, context, event bus, and tools together to step through a task loop.

**Role in the system**: The Runtime is the top-level coordinator. It receives an agent name and task, then drives the execution loop: resolve the agent and model, call the LLM, execute any tool calls or parse structured output, track state via `RuntimeStateMachine`, emit lifecycle events, and manage cancellation via `ExecutionContext`. Step result handling is delegated to `handleStepResult()` which routes between tool execution and structured output parsing. Model `finishReason` is no longer mapped to stop reasons — every agent produces structured output via `OutputStrategy`. Both `StepLoop` and direct callers depend on it.

**Dependencies**: `Context`, `EventBus`, `History`, `Model`, `Provider`, `Agent`, `Tool`, `ExecutionContext`, `RuntimeStateMachine`, `OutputStrategy`
