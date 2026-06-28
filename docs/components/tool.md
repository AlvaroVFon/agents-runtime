# Tool

**Responsibility**: Contract for a system tool that the agent can invoke — validate arguments, execute, and return results.

**Role in the system**: Tools are the agent's interface to the outside world (filesystem, shell, network). The abstract `Tool` class defines `validate()` and `execute()` — validation runs before execution to catch bad arguments early. `ToolRegistry` registers and resolves tools by name. When the LLM returns a `ToolCall`, the Runtime finds the tool in the agent's list and runs it.

**Dependencies**: `ToolCall`, `ToolResult`, `ToolParameters`, `ValidationResult`
