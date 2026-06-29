# Tool

**Responsibility**: Contract for a system tool that the agent can invoke. Defines the `Tool` interface, the self-contained `parse → safe → run` pipeline each tool runs internally, and the shared guardrail patterns used to reject dangerous operations.

**Role in the system**: Tools are the agent's interface to the outside world (filesystem, shell, network). Each tool is a class registered in a `ToolRegistry` and provided to the model through a `ToolAdapter` (per provider). The runtime is a dumb orchestrator: it calls `tool.execute(args, toolCallId, signal)` and forwards the result without knowing the tool's internals.

## The Tool contract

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

The interface exposes **only `execute`**. `parse` and `safe` are public on the concrete class (for unit tests) but absent from the interface.

## Internal pipeline

`execute` runs three phases internally. Each tool's `parse` coerces `Record<string, unknown>` to typed args, `safe` checks the typed args against guardrails, and `run` performs the I/O. The local result bindings follow the same naming pattern: `parse()` → `parsed`, `safe()` → `safe`. Long-running tools combine their internal timeout with the external `AbortSignal` via `AbortSignal.any([...])`.

## Why self-contained

The runtime used to orchestrate `validate → safe → execute` itself. Two bugs forced the change:

1. `AbortSignal` never reached the tool — graceful shutdown could not cancel a long-running `bash`.
2. The system of types was theater — the runtime passed the original `Record<string, unknown>` to `execute`, not the typed `safety.args`. Each tool re-validated internally.

Making the tool self-contained puts the responsibility where the context is. The tool knows how to combine signals, what defaults to apply, and what the security policy is. See ADR-005 for the full decision.

## Registration

Tools are registered once in a `ToolRegistry` and provided to the model through a `ToolAdapter` (per provider). The `Provider.getModel()` method receives `agent.tools` in `GetModelConfig`, so each agent only sees the tools it is allowed to call.

**Dependencies**: `ToolCall`, `ToolResult` (`@/core/tool/types.js`), `ToolParameters`, `ValidationResult`; `Logger` (for tools that need it); `EventStore` (optional, for tool persistence). Shared guardrail patterns live in `@/core/tool/patterns.ts`.
