# ADR-021: Summary Context Manager — LLM-Based Context Compression

## Status

Accepted

## Context

The runtime uses a `SlidingWindowContextManager` that trims messages by pure
recency: when the token budget is exceeded, the oldest non-system messages are
dropped. This works but has a known cost — once a message is dropped it is
gone forever, and the model receives no condensed representation of what was
removed.

For multi-turn agent conversations, critical information from earlier turns
(file contents discovered, decisions made, constraints discussed) can be lost
when the sliding window evicts them. The model has no way to recover that
context.

### Existing patterns in the ecosystem

Both LangChain (SummarizationMiddleware, SummarizationNode) and LlamaIndex
(ChatMemoryBuffer with token limits) provide summarization-based compression
as a first-class pattern. The common approach is:

1. Monitor token usage against a threshold (e.g. 80% of context window)
2. When exceeded, send older messages to a (cheaper) LLM for summarization
3. Replace the summarised messages with a single system message containing
   the condensed summary
4. Keep the most recent N messages intact so the agent maintains immediate
   conversational continuity

### Design constraints

- The `ContextManager` interface must remain pure — no knowledge of `Model`
- The `Context` facade must remain pure — no knowledge of `Model`
- Summarization is an optional capability, not a replacement for the sliding
  window
- The decision to summarise (when, how much) belongs to the context manager
  implementation, not to the runtime

## Decision

### 1. Async trim

`ContextManager.trim()` becomes async to support LLM calls during
compression. The `SlidingWindowContextManager` simply adds `async` — its
logic is unchanged.

### 2. SummaryContextManager as a decorator

A new `SummaryContextManager` wraps any existing `ContextManager` (typically
`SlidingWindowContextManager`) and intercepts `trim()` calls:

```typescript
class SummaryContextManager implements ContextManager {
  fallback: ContextManager // typically SlidingWindowContextManager
  model: Model // injected at construction time
  threshold: number // 0.8 = summarise at 80% of context window
  keepRecent: number // 4 = keep last 4 messages untouched
}
```

### 3. Flow

```
trim(messages, tokens, maxTokens)
  │
  ├─ tokens <= maxTokens * threshold?
  │     └─ delegate to fallback (bypass)
  │
  ├─ Separate system messages (preserved verbatim)
  ├─ Split history into summarizable + recent (last keepRecent)
  ├─ Call model.chat() with a summarisation prompt
  ├─ Replace summarizable chunk with a single system message
  ├─ fallback.trim() for final token-fit adjustment
  └─ return result
```

### 4. Model injection

The `Model` is injected at construction time via the `Wire` composition root,
not passed through `trim()` or `Context`. This keeps the `ContextManager`
interface and the `Context` facade free of model dependencies.

## Consequences

**Positive:**

- Context lost to truncation is now condensed rather than dropped outright
- The `SummaryContextManager` is a transparent decorator — any code that
  works with `ContextManager` works with it unchanged
- `ContextManager` interface gains one breaking change (sync → async) but
  no new coupling
- Threshold and keepRecent are configurable per instance
- The `SlidingWindowContextManager` remains as the stateless fallback for
  users who don't want LLM-based compression

**Negative:**

- Each summarisation step adds latency and token cost (one extra LLM call)
- The summarised content is a lossy compression — details may be elided
- The `SlidingWindowContextManager` tests and all `Context` tests needed
  updating from sync to async (mechanical change, no logic change)

**Risks:**

- If the model used for summarisation is too expensive, the cost could
  outweigh the benefit. Mitigation: the model is injected at the wire level
  so a cheap model (e.g. a small local one) can be used for summarisation
  while a larger model handles the actual agent work.
- Summarisation during a critical agent step adds latency. Mitigation:
  the threshold (default 0.8) means summarisation only triggers near the
  limit, not on every step.

## Related

- ADR-005: Tool Contract — Minimal Interface (established the adapter pattern)
- ADR-010: Event Ownership (CONTEXT_TRIM event emitted by Context)
