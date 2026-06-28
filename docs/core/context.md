# Context

**Responsibility**: Facade that composes a `History` and `ContextManager` to produce token-budgeted message windows for model calls.

**Role in the system**: The LLM has a fixed context window. `ContextManager` is the strategy that trims messages and their token counts to fit within `maxTokens`. `Context` exposes `getWindow()` which returns the trimmed message list the agent should send to the model on each step.

**Dependencies**: `History`, `ContextManager`, `Message`
