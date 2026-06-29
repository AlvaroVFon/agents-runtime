# ADR-005: Tool Contract — Minimal Interface, Self-Contained Tool

## Status

Accepted (revised from ROADMAP proposal)

## Context

The `ROADMAP.md` proposed Fase 12 as "Tool contract fixes" with two bugs to fix:

1. **`abortSignal` not propagated to tools** — `Runtime.executeTools` called `tool.execute()` without a signal. The graceful shutdown (ADR-001) could not cancel a long-running `bash` mid-execution.
2. **Validated args were discarded** — the runtime orchestrated `validate → safe → execute`, but passed the original `Record<string, unknown>` to `execute`, not the typed `safety.args`. Each tool re-validated internally. The system of types was theater: what you validated was not what you executed.

The ROADMAP proposed fixing both bugs while keeping the same interface shape:

```ts
interface Tool<TArgs = unknown> {
  validate(args: Record<string, unknown>): ValidationResult<TArgs>
  safe(args: TArgs): ValidationResult<TArgs>
  execute(args: TArgs, toolCallId: string, signal?: AbortSignal): Promise<ToolResult>
}
```

The rationale was: the runtime orchestrates the pipeline, the tool just executes. That proposal turned out to be wrong on closer inspection. The interface leaks details the runtime does not need, and the type signature is dishonest (TArgs goes in, but only the tool's internal re-validation actually used it).

## Decision

Reduce the `Tool` interface to a single public method, push the pipeline inside the tool, and make the runtime a dumb orchestrator.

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

Each tool is self-contained. It runs an internal pipeline `parse → safe → run` from its own `execute`:

```ts
async execute(args, toolCallId, signal?) {
  const parsed = this.parse(args)
  if (!parsed.ok) return { toolCallId, output: `Error: ${parsed.error}` }
  const safe = this.safe(parsed.args)
  if (!safe.ok) return { toolCallId, output: `Error: ${safe.error}` }
  return this.run(safe.args, toolCallId, signal)
}
```

`parse` and `safe` are **public on the concrete class** (so unit tests can target them in isolation) but **not part of the interface** — the runtime never calls them directly.

`BashTool.run` combines its internal timeout with the external `AbortSignal` via `AbortSignal.any`:

```ts
const combinedSignal = signal
  ? AbortSignal.any([AbortSignal.timeout(args.timeout_ms), signal])
  : AbortSignal.timeout(args.timeout_ms)
await execAsync(args.command, { ..., signal: combinedSignal })
```

Whichever signal fires first wins. The tool is the only place that knows how to combine them.

## Differs from ROADMAP proposal

The original ROADMAP Fase 12 proposal kept the same interface shape and added `signal` as a third `execute` parameter. The final design differs in four ways:

| Aspect              | ROADMAP proposal                                     | Final design                                   |
| ------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| Interface           | `interface Tool<TArgs = unknown>` with three methods | `interface Tool` with one method               |
| `execute` signature | `(args: TArgs, id, signal?)`                         | `(args: Record<string, unknown>, id, signal?)` |
| `validate` name     | `validate(args): ValidationResult<TArgs>`            | `parse(args): ValidationResult<TArgs>`         |
| Pipeline ownership  | Runtime orchestrates `validate → safe → execute`     | Tool runs `parse → safe → run` internally      |

The first three are direct consequences of the fourth. Once the tool owns the pipeline, the runtime no longer needs `TArgs` as a generic (it never sees the typed value) and no longer needs `validate`/`safe` on the interface (it never calls them). And once the runtime cannot reach the validation step, the method's name should match what it does — and `parse` (input shape in, typed shape out) is what the signature actually describes.

### Why `validate` was renamed to `parse`

The signature `validate(args: Record<string, unknown>): ValidationResult<TArgs>` is a parser. The name `validate` was a smell:

- `validate` implies checking constraints (positive number, non-empty string, allowed value range).
- The method actually coerces and normalizes: it applies defaults for optional args, returns typed output or a generic "missing field" error.
- The original `validate` was a misnomer; renaming it to `parse` matches the signature.

`safe` keeps its name because it does check constraints: dangerous bash patterns, blocked system paths, sensitive files. The distinction is meaningful: `parse` is the format gate, `safe` is the security gate.

### Why local variables are `parsed` and `safe`

Same principle applied to the local result bindings in `execute`. The original code used `validation` and `safety`:

```ts
const validation = this.validate(args) // mismatch: method is validate, var is validation
const safety = this.safe(validation.args) // awkward: safe() returns... safety?
```

The final code follows a self-explanatory pattern: the variable is named after the method that produced it.

```ts
const parsed = this.parse(args)
const safe = this.safe(parsed.args)
```

`safe.args` reads as "the args that came out of the safety check". No `safetyCheck` or `safetyResult` middle name. The reader can see the chain `parse → safe → run` from the variable names alone.

## Consequences

### Positive

- **Contract is honest**: the runtime passes `Record<string, unknown>`, the method signature says `Record<string, unknown>`. No mismatch, no theater.
- **Tool is reusable outside the runtime**: a unit test or a future pipeline driver can call `tool.execute(args, id, signal)` directly without going through the runtime's orchestration. The tool is a real unit.
- **Tool owns its own context**: how to combine internal timeouts with external signals, what defaults to apply, what the security policy is — all of that lives in one place. The runtime cannot get it wrong because it does not try.
- **`AbortSignal` reaches the tool**: the runtime forwards `executionContext.abortSignal` to every tool. Graceful shutdown now cancels in-flight bash commands.
- **Minimal interface**: a future review or new contributor only needs to understand `execute` to use a tool. The two private phases (`parse`, `safe`) are not part of the public contract.

### Negative

- **No pipeline observability from the runtime**: the runtime no longer sees `parse` and `safe` as discrete steps. If we later want to emit `TOOL_PARSE_OK` / `TOOL_SAFE_OK` events, we have to instrument inside the tool, not the runtime.
- **Duplicated pipeline boilerplate**: every tool now has the same 6-line `execute` body (parse → check → safe → check → run). Acceptable for 5 tools; would be worth extracting a helper if we had 20+.
- **`AbortSignal` ignored for short-I/O tools**: read/write/list don't pass the signal to `fs.promises` calls. The promise can still be cancelled by the runtime via `Promise.race` patterns, but not natively. A future optimization (Node 22+ has `signal` for `fs.promises.readFile`).

## Alternatives Considered

### Keep the original ROADMAP proposal

Add `signal` to `execute` and pass `safety.args` from the runtime, but otherwise keep `validate`/`safe` on the interface. Rejected because it does not fix the design smell — it just adds a parameter and patches around the type mismatch.

### Keep `validate` as the method name

Reasoning: the term "validation" is widely used in the codebase (e.g. `ValidationResult<T>`), the docs say "validate", and tests already use it. Renaming breaks continuity. Rejected because the smell is real: the signature is a parser, and forcing future contributors to remember "validate means parse here" is exactly the kind of in-joke that erodes clarity. Better to rename once and be done.

### Use a base class instead of an interface

Have `BaseTool` with a templated `execute` that calls `parse` → `safe` → an abstract `run`. Saves boilerplate but adds inheritance. Rejected because composition + interface is the project pattern (see ADR-002), and the boilerplate is 6 lines per tool — a worthwhile trade for keeping the contract explicit.

### Have the runtime call `parse`/`safe` but not the tool

Compromise: keep the methods on the interface, runtime orchestrates them, but each tool's `execute` is the _only_ entry point and runs the same pipeline internally for callers that bypass the runtime. Rejected because that creates two valid call paths, which is worse than picking one. The tool owns its own pipeline — there is only one path.

## Revert

To revert, restore the three-method interface (`validate` + `safe` + `execute`) and put the `parse → safe → run` orchestration back in `Runtime.executeTools`. The 5 system tools keep their `parse`/`safe`/`run` methods; the change is purely in `Tool` and `Runtime`. ~50 lines of churn.

## Changelog

- 2026-06-29: Initial draft and acceptance (Fase 12)
