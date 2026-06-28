# Model

**Responsibility**: Contract for an LLM model — synchronous chat, streaming, token counting, and capability introspection.

**Role in the system**: The `Model` interface abstracts the LLM. Agents call `model.execute()` with messages and tools, and receive a `ModelResponse` with content and optional `ToolCall`s. `ModelCapabilities` tells callers what the model supports (tool calling, streaming). `ModelOptions` controls generation parameters. Each provider implements this interface per model.

**Dependencies**: `Tool`, `Message`, `ModelCapabilities`, `ModelOptions`, `ModelResponse`, `StreamChunk`, `ToolCall`
