# ADR-002: Provider Adapters Use Official SDKs with Type Mapping

## Status

Accepted

## Context

Each provider in the runtime (Ollama, OpenAI-compatible) needs to communicate with an external LLM API. There are two approaches to implement this communication:

**Option A — Raw HTTP**: Use `fetch()` directly, define all request/response types manually, parse SSE streams in-house.

**Option B — Official SDK**: Install the provider's official TypeScript SDK, use its types for request/response, rely on the SDK for HTTP and SSE handling.

The Ollama provider was built with Option B from the start (the `ollama` npm package). When implementing the OpenAI-compatible provider (Fase 3b), the first attempt used Option A (raw fetch + custom types). This was rejected because:

1. **Reinvented types**: `OpenAIMessage`, `OpenAIChatResponse`, `OpenAIToolCall` etc. duplicated what the SDK already exports.
2. **Reimplemented transport**: SSE parsing, error handling, auth headers — all handled by the SDK.
3. **Inconsistent with Ollama**: The Ollama provider receives `Ollama` (the SDK client) via DI. The OpenAI provider should follow the same pattern.
4. **Maintenance burden**: Any API change requires updating both the custom types and the adapter logic.

## Decision

All provider adapters MUST use the provider's official TypeScript/Node.js SDK as a dependency. The adapter layer maps between SDK types and domain types — it does NOT define API wire types from scratch.

### Pattern

Each provider module has 4 adapters (`message`, `tool`, `model`, `provider`):

- **`provider.adapter.ts`** — Constructor receives the SDK client via DI. Never creates the client internally.
- **`model.adapter.ts`** — Constructor receives the SDK client as a dependency. Uses the client for `chat()` and `chatStream()`.
- **`message.adapter.ts`** — Maps `Message` (domain) → SDK message type (e.g. `ChatCompletionMessageParam`).
- **`tool.adapter.ts`** — Maps `Tool[]` (domain) → SDK tool type (e.g. `ChatCompletionTool`). Maps SDK tool calls back to domain `ToolCall`.

### OpenAI-specific: Union type narrowing

The OpenAI SDK uses union types for tool calls and tool definitions:

- `ChatCompletionMessageToolCall` = `ChatCompletionMessageFunctionToolCall | ChatCompletionMessageCustomToolCall`
- `ChatCompletionTool` = `ChatCompletionFunctionTool | ChatCompletionCustomTool`

Adapters must narrow these unions with `type === 'function'` guards before accessing `function` properties.

For streaming chunks, `Choice.Delta.ToolCall` is a distinct type from `ChatCompletionMessageToolCall` (optional fields, `index` property for delta accumulation). Streaming tool call conversion requires a separate method (`toDomainFromDelta()`).

## Consequences

### Positive

- Consistent pattern across providers (Ollama, OpenAI, future providers)
- SDK handles HTTP transport, SSE parsing, auth, retries, timeouts
- SDK types are always current with the API — no drift between custom types and wire format
- Less code to maintain per provider
- Existing type narrowing patterns (`is type` guards) handle SDK union types cleanly

### Negative

- Adds a dependency per provider (`openai`, `ollama`, etc.)
- SDK version updates may introduce breaking type changes that require adapter updates
- Streaming delta types (`Choice.Delta.ToolCall`) differ from response types, requiring separate mapping logic

## Alternatives Considered

### Raw fetch with custom types

Rejected. Duplicates SDK functionality, creates maintenance burden, inconsistent with Ollama provider.

### Vercel AI SDK as unified provider layer

Deferred. The `ai` + `@ai-sdk/*` packages provide a unified multi-provider abstraction that could replace our entire provider layer. This is a larger architectural decision. For now, individual SDKs keep the pattern simple and the learning value high. See ROADMAP Fase 9+ for potential re-evaluation.

## Revert

To revert, remove the `openai` dependency, delete `src/adapters/providers/openai/`, and restore `ProviderId.OpenAI` removal from `provider_id.ts`. Each provider returns to its own integration strategy.

## Changelog

- 2026-06-27: Initial draft and acceptance
