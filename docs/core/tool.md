# Tool

**Responsibility**: Contract for a system tool that the agent can invoke — parse arguments, check safety, execute, and return results.

**Role in the system**: Tools are the agent's interface to the outside world (filesystem, shell, network). The `Tool` interface exposes a single public method, `execute`, that the runtime calls. Each tool is self-contained: it runs its own internal pipeline (parse → safe → run) so the runtime does not need to know tool internals.

```ts
interface Tool {
  readonly name: string
  readonly description: string
  readonly parameters: ToolParameters
  execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult>
}
```

**Internal pipeline** (private to each tool, called from `execute`):

- **`parse(args)`** — coerces `Record<string, unknown>` to typed args (returns `ValidationResult<TArgs>`). Applies defaults for optional args, rejects malformed input.
- **`safe(args)`** — checks if the operation is safe to execute (security guardrails). If it returns `ok: false`, execution is skipped and the error is returned to the LLM.
- **`run(args, toolCallId, signal?)`** — performs the actual operation (I/O, shell, etc.). Honors the `AbortSignal` so the runtime can cancel a tool mid-execution.

`ToolRegistry` registers and resolves tools by name. When the LLM returns a `ToolCall`, the Runtime finds the tool in the agent's list and calls `execute(args, toolCallId, signal)`. The tool is responsible for its own argument handling.

**Dependencies**: `ToolCall`, `ToolResult`, `ToolParameters`, `ValidationResult`
