# ADR-013: Agent Result — Hide parse complexity from Runtime

## Status

Accepted

## Context

The `Agent` interface exposed `parseOutput(content: string): ParseResult<AgentOutput>` as a public method alongside `execute()`. This meant:

- `Runtime.handleStepResult()` called `agent.parseOutput(response.content)` directly, coupling the runtime to a JSON-parsing implementation detail of `SimpleAgent`.
- The public API surface had two methods when callers only need one: "execute the agent and give me the result."
- `Runtime` stored `parsedOutput: string | null` as internal state, coordinating a concern (output parsing) that belongs within the agent boundary.
- Every `Agent` implementor was forced to provide a `parseOutput` method even if their output strategy didn't use JSON.

Doing nothing would keep the leaky abstraction, making it harder to introduce non-JSON agents or change the parsing strategy without touching `Runtime`.

## Decision

Replace `parseOutput` with a discriminated union return type `AgentResult` on `Agent.execute()`:

```typescript
export type AgentResult =
  | { kind: 'output'; output: AgentOutput; response: ModelResponse }
  | { kind: 'tool_calls'; toolCalls: ToolCall[]; response: ModelResponse }
  | { kind: 'parse_error'; feedback: string; response: ModelResponse }
```

- `Agent.execute()` now returns `AgentResult` instead of `ModelResponse`.
- `SimpleAgent` internally calls its `OutputParser` after `model.chat()` and selects the appropriate variant.
- `Runtime.handleStepResult()` pattern-matches on `agentResult.kind` instead of calling `agent.parseOutput()`.
- `ParseResult` remains as a private/internal type used by `OutputParser` and `SimpleAgent`; it is no longer part of the `Agent` contract.

## Consequences

### Positive

- `Agent` interface drops `parseOutput` — one method, one responsibility.
- `Runtime` no longer knows about JSON parsing. It handles three clear result kinds: output, tool_calls, parse_error.
- The parse retry loop stays in `Runtime` (it is orchestration — adding feedback messages to history), but the parsing itself is fully encapsulated in `SimpleAgent`.
- Non-JSON agents can implement `execute()` without needing a parsing method.
- `StepResult.response` stays `ModelResponse` (extracted from `AgentResult.response`), so loops and events see no API change.

### Negative

- `AgentResult` introduces a cross-module dependency from `agent_output_types.ts` to `@core/model/types.js` and `@core/tool/types.js`.
- `SimpleAgent` grows slightly: `execute()` now does three things (chat, check tool calls, parse) instead of delegating parse to a separate call.

## Alternatives Considered

### Keep `parseOutput` but move parsing retry into Agent

Would have required passing `History` into `Agent.execute()` so the agent could inject parse-feedback messages itself. This conflates agent logic with history management and breaks the hexagonal boundary — `Agent` (core domain) should not depend on `History` (io/logging).

### Module-level `parseOutput` function (status quo ante)

The previous approach used a standalone function in `output_parser.ts`. It was already an improvement over a static class, but still forced the runtime to import and call it explicitly.

### Embed parse feedback directly in the model response

Rejected because feedback messages (`"Your output is not valid JSON..."`) are a user-facing concern, not a model-level concern. The model should return raw content; parsing and feedback belong to the agent layer.

## Revert

- Restore `parseOutput` to `Agent` interface.
- Change `Agent.execute()` return type back to `Promise<ModelResponse>`.
- Update `SimpleAgent.execute()` to delegate to `model.chat()` only.
- Update `Runtime.handleStepResult()` to call `agent.parseOutput(response.content)`.
- Revert test mocks and helpers to include `parseOutput`.
- All revert changes are local to `src/core/agent/`, `src/core/runtime/`, and test files.

## Changelog

- 2026-07-07: Initial draft and acceptance
