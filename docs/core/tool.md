# Tool

**Responsibility**: Contract for a system tool that the agent can invoke — validate arguments, check safety, execute, and return results.

**Role in the system**: Tools are the agent's interface to the outside world (filesystem, shell, network). The `Tool` interface defines three methods:

- **`validate()`** — checks argument format and coerces to typed args. Runs first to catch malformed input early.
- **`safe()`** — checks if the operation is safe to execute (security guardrails). Runs after `validate()`, before `execute()`. If it returns `ok: false`, the Runtime returns a safety error and skips execution.
- **`execute()`** — performs the actual operation (I/O, shell, etc.).

`ToolRegistry` registers and resolves tools by name. When the LLM returns a `ToolCall`, the Runtime finds the tool in the agent's list, validates, safety-checks, and executes.

**Dependencies**: `ToolCall`, `ToolResult`, `ToolParameters`, `ValidationResult`
