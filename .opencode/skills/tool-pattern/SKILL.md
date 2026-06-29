---
name: tool-pattern
description: 'Trigger: create tool, new tool, add tool, implement tool, refactor tool. Use when creating, modifying, or reviewing a tool. Covers the Tool contract (execute-only), parse/safe methods, internal execute pipeline, ToolParameters, ToolRegistry injection, error handling, and tests.'
license: MIT
metadata:
  author: 'Álvaro Villamarín'
  version: '2.0'
---

# Tool Pattern

## Activation Contract

Create or modify a tool when:

- A new system tool is needed (filesystem, shell, network, future)
- An existing tool's `parse`/`safe`/`run` pipeline changes
- The user asks to add a tool capability

Do NOT modify a tool when:

- The change is a bug fix in `run` (just fix and test)
- The change affects the `Tool` interface itself (escalate — see ADR-005)

## File layout

```
src/core/tool/
  tool.ts                 # Tool interface (execute-only; no public parse/safe)
  types.ts                # ToolCall, ToolResult, ToolParam, ToolParameters, ToolParamType, ValidationResult
  tool_registry.ts        # ToolRegistry (register / get / getAll)
  tool_definitions.ts     # ToolName and ToolDescription enums
  patterns.ts             # Shared guardrail patterns

src/adapters/tools/<category>/
  <snake_case>.tool.ts    # Tool implementation

tests/adapters/tools/<category>/
  <snake_case>.tool.test.ts
```

Tools are **provider-agnostic**: a `Tool` class is registered once in a `ToolRegistry` and reused across providers. Each provider translates the `Tool` to its wire format through its own `ToolAdapter` (see `provider-pattern`).

## The Tool contract

The interface exposes **only `execute`**. Each tool is self-contained: it runs its own internal pipeline `parse → safe → run` so the runtime does not need to know tool internals. See `assets/example-tool.ts` for a complete implementation.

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

- The runtime is a dumb orchestrator. It calls `tool.execute(args, toolCallId, signal)` and forwards the result.
- The `signal` parameter is an `AbortSignal` propagated from `ExecutionContext`. Long-running tools honor it so `runtime.cancel()` can interrupt them.
- `ToolResult.output` is **always a `string`** — serialize structured data with `JSON.stringify` before returning.

## Internal pipeline (private to each tool)

`execute` runs three phases internally. The local result bindings follow the same naming pattern: the variable is named after the method that produced it (`parse()` → `parsed`, `safe()` → `safe`).

```ts
async execute(args, toolCallId, signal?) {
  const parsed = this.parse(args)              // Record<string, unknown> → TArgs
  if (!parsed.ok) return { toolCallId, output: `Error: ${parsed.error}` }
  const safe = this.safe(parsed.args)          // semantic check
  if (!safe.ok) return { toolCallId, output: `Error: ${safe.error}` }
  return this.run(safe.args, toolCallId, signal)
}
```

| Phase  | Visibility | Responsibility                                          |
| ------ | ---------- | ------------------------------------------------------- |
| `parse` | public on concrete class | Coerce `Record<string, unknown>` → `TArgs`. Apply defaults for optional args. The signature is parseo, not validation — hence the name. |
| `safe`  | public on concrete class | Reject dangerous operations. Imports guardrail patterns from `references/guardrail-patterns.md`. |
| `run`   | private                  | I/O. Honors the `signal` parameter. |

`parse` and `safe` are public on the concrete class (so unit tests can target them in isolation) but **absent from the interface** — the runtime never calls them directly.

## File naming and location

- Path: `src/adapters/tools/<category>/<snake_case>.tool.ts`
- Class: `PascalCaseTool` and `implements Tool` (no generic)
- Typed args interface: `XxxArgs` defined above the class, scoped to the file
- Use `ToolName` and `ToolDescription` enums from `tool_definitions.ts`. Add new entries before creating the tool
- All metadata fields are `readonly`
- Imports use `@/core/...` with the `.js` extension and `import type` for type-only imports
- No comments

## Hard Rules — implementing a tool

1. **`parse` normalizes and coerces, never throws.** Returns `ValidationResult<TArgs>`. The runtime expects `{ ok: false, error: string }`, never an exception. Apply defaults for optional args so `run` works with already-typed values.
2. **`safe` rejects, never transforms.** Same `ValidationResult<TArgs>` shape. Imports shared guardrails from `references/guardrail-patterns.md`.
3. **`run` honors the signal.** Long-running tools combine their internal timeout with the external `AbortSignal` via `AbortSignal.any([...])`. Short I/O tools can ignore the signal — prefix the parameter with `_` (`_signal?: AbortSignal`).
4. **Wrap real exceptions as `Error: <message>` strings.** Filesystem, network, and parsing failures are caught in `run` and converted to plain text in `output`.
5. **Always echo the `toolCallId`.** Whatever the provider passes in, the same id goes back on the `ToolResult`.
6. **Serialize non-string output.** `output` is typed as `string`. If the tool returns structured data, use `JSON.stringify` and document the shape in the tool description.

## Error handling convention

Tools return errors as **strings**, not exceptions. Rationale:

- The LLM is the consumer. It reads `output` as text and re-runs with corrected args when it sees an error message.
- The provider loop awaits `execute` and forwards whatever it returns — there is no exception contract to maintain.
- `Error: <message>` is the canonical prefix. It is greppable, easy to assert on, and keeps the contract uniform across tools.
- The same rule applies to `parse` and `safe`: they return `{ ok: false, error }`, never throw. `execute` wraps the error with the `Error: ` prefix.

If a tool needs to signal something more structured than a string, return it as JSON inside `output` and document the shape.

## Testing

Mirror the source path under `tests/`. Use `node:test` + `node:assert` — no third-party test frameworks. See `assets/test-structure.ts` for the full layout.

Coverage requirements:

1. **Metadata** — assert `name`, non-empty `description`, and the `parameters` shape.
2. **`parse`** — one `it` per parsing rule. Assert on `result.ok` and (when ok) on the typed `result.args`; assert on `result.error` when not ok. Test that defaults are applied for optional args.
3. **`safe`** — one `it` per guardrail rule.
4. **Happy path** — call `execute` with valid args, assert on `output` and that `toolCallId` is echoed back.
5. **Real error path** — exercise the actual failure (e.g. file does not exist) and assert the `Error: ...` prefix plus the underlying message.
6. **Pipeline error paths** — verify that `execute` with malformed args returns a parse error, and with dangerous args returns a safe error.
7. **AbortSignal propagation** — for long-running tools, verify that an external `AbortSignal` interrupts execution. For tools that combine signals, verify that whichever fires first wins.

Use `mock.method()` from `node:test` only when you need to spy on injected dependencies. Pure tools do not need it.

## Output Contract

Return:

- Path of the new tool under `src/adapters/tools/<category>/`
- Path of the new test under `tests/adapters/tools/<category>/`
- Whether `ToolName` and `ToolDescription` entries were added to `tool_definitions.ts`
- Whether the tool follows the `parse → safe → run` pipeline
- Whether guardrail imports use the shared `patterns.ts` (per `references/guardrail-patterns.md`)

## References

- `assets/example-tool.ts` — complete working example of a minimal tool
- `assets/test-structure.ts` — describe/it layout for tool tests
- `references/tool-param-types.md` — `ToolParamType` union and extra fields
- `references/guardrail-patterns.md` — shared guardrail imports and usage
- `references/registration-flow.md` — diagram of `ToolRegistry` → `Provider` → `Model` → `ToolAdapter`
- `references/reference-tools.md` — table of the 3 reference tools in `src/adapters/tools/system/`
- `docs/adrs/005-tool-contract.md` — the design decision behind the minimal interface
