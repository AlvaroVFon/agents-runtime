# Runtime

**Responsibility**: Central execution orchestrator that wires agents, models, providers, history, context, event bus, and tools together to step through a task loop.

**Role in the system**: The Runtime is the top-level coordinator. It receives an agent name and task, then drives the execution loop: resolve the agent and model, call the LLM, execute any tool calls, track state via `RuntimeStateMachine`, emit lifecycle events, and manage cancellation via `ExecutionContext`. Both `StepLoop` and direct callers depend on it.

**Dependencies**: `Context`, `EventBus`, `History`, `Model`, `Provider`, `Agent`, `Tool`, `ExecutionContext`, `RuntimeStateMachine`
