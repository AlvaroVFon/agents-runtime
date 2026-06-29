# ADR-007: Output Strategy — Polymorphic Validation via Strategy Pattern

## Status

Accepted

## Context

Phase 13 introduced deterministic agent output with `OutputKind` enum, `OutputParser` (static class), and a `getOutputFormatInstructions` function — all living in `agent_output.types.ts`. After implementation, several design smells became apparent:

1. **`outputKind` was optional** (`OutputKind | undefined`), creating two code paths in `Runtime.step()` — one for structured output parsing, one for `determineStopReason` based on model `finishReason`. Every agent should produce structured output; there is no reason for an agent to skip it.

2. **Non-extensible switches** — adding a new output kind required touching 4+ files: enum, `getOutputFormatInstructions`, `OutputParser.validateFields`, and `AGENT_OUTPUT_KINDS` mapping. Each switch was a hidden coupling point that would be missed by someone adding a new agent type.

3. **Function in a types file** — `getOutputFormatInstructions` was a runtime function in `agent_output.types.ts`, violating the convention that types files contain only interfaces, enums, and type aliases.

4. **Runtime knew too much** — `Runtime.step()` had an inline `if/else if/else` block that directly imported and called `OutputParser.parse()`. The runtime orchestrated output parsing logic instead of delegating it.

5. **Static class with no state** — `OutputParser` was a class with only static methods but no instance state. It could be a module-level function.

## Decision

Replace the switch-based output system with a **Strategy pattern**:

```
OutputKind enum  ──maps──>  OutputStrategy implementations
                                   │
                           validate() + formatInstructions()
```

### Structural changes

- **`OutputKind` moved** from `agent_output.types.ts` to `agent.types.ts`, alongside `AgentName`. The two enums define the agent taxonomy together.
- **`outputKind` is mandatory** on the `Agent` interface. Every agent produces structured output. `GeneralOutput` (with `summary` + optional `keyFindings`) covers free-form responses.
- **`getOutputFormatInstructions` removed** from `agent_output.types.ts`. Each `OutputStrategy` provides its own `formatInstructions()`.
- **`AGENT_OUTPUT_KINDS` mapping removed** from `agent_output.types.ts`. Replaced by `AGENT_OUTPUT_KIND` in `agent.types.ts` typed as `Record<AgentName, OutputKind>`.

### Strategy interface

```ts
// output_strategy.interface.ts
export interface OutputStrategy {
  validate(parsed: Record<string, unknown>): string[]
  formatInstructions(): string
}
```

Each `OutputKind` has one concrete implementation that owns its validation rules and format template. The registry `OUTPUT_STRATEGIES: Record<OutputKind, OutputStrategy>` is the single source of truth.

### Runtime delegation

`Runtime.step()` delegates to `handleStepResult()` which:

1. Checks max iterations guard first (short-circuit before any processing)
2. Routes tool calls to `executeTools()` or structured output to `parseOutput()`
3. Handles retry logic internally

`Runtime.determineStopReason()` is removed. Model `finishReason` is no longer mapped to `StopReason` — all responses go through structured output parsing. If parsing fails, the retry loop handles it.

### Static class removed

`OutputParser` (static class) is replaced by a module-level `parseOutput()` function. Helper functions (`extractJson`, `validateFields`, `hasString`) are module-private.

### Common preamble extracted

The repeated JSON preamble line in `formatInstructions()` is extracted to a shared `JSON_PREAMBLE` constant. Each strategy still owns its own JSON template — extracting templates to enums was considered and rejected (see alternatives).

## Consequences

### Positive

- **Adding a new agent with structured output requires exactly 3 touch points**: `AgentName` enum entry, `OutputKind` enum entry, `OutputStrategy` implementation. No switches to update.
- **`agent_output.types.ts` is now purely a types file** — only data interfaces (`AgentOutput`, `PlanOutput`, `ReviewOutput`, `GeneralOutput`) and `ParseResult`.
- **Runtime no longer knows about output parsing** — `step()` is a single delegation to `handleStepResult()`.
- **No dead code paths** — `outputKind` is always defined, `determineStopReason` and its `else` branch are gone.
- **Test coverage** — all 506 tests pass.

### Negative

- **Slight indirection** for format instructions — instead of a function call, callers go through `OUTPUT_STRATEGIES[kind].formatInstructions()`. Readable but one more hop.
- **Strategy classes are stateless singletons** — could be module-level objects instead of classes, but classes enforce the interface contract at the type level.

## Alternatives Considered

### Static methods on OutputParser (baseline — rejected)

Keep the original design with a static class and switch statements. Rejected because adding a new output kind required changes in 4+ files and the switches were not extensible without modifying existing code.

### Extract format templates to enums

Define the JSON format instructions as enum values or constant records. Rejected: JSON templates are multi-line strings, not closed-set symbolic constants. Moving them to enums adds indirection without type safety benefit — the reader loses the ability to see the template alongside the validation logic.

### Inline output parsing in Runtime (baseline — rejected)

Keep the `if/else if/else` block inside `step()`. Rejected because it violates the single-responsibility principle and makes the runtime harder to test and extend.

## Revert

To revert, reverse the following:

- Restore `OutputKind` to `agent_output.types.ts`, restore `getOutputFormatInstructions()` and `AGENT_OUTPUT_KINDS`.
- Change `outputKind` back to `OutputKind | undefined` in `Agent` interface and `SimpleAgent`.
- Restore `OutputParser` static class, restore the switch in `validateFields`.
- Restore inline `if/else if/else` in `Runtime.step()` and `determineStopReason()`.
- Delete `output_strategy.interface.ts` and `output_strategies.ts`.
- Remove `AGENT_OUTPUT_KIND` from `agent.types.ts`.
- Revert all test stubs back to `outputKind: undefined`.
- 506 tests should pass (all current tests would be reverted to their previous passing state).

## Changelog

- 2026-06-29: Initial draft and acceptance
