# ADR-003: Tool Result Cache for Read-Only Tools

## Status

Proposed

## Context

During long agentic runs, agents repeatedly call read-only tools (ReadFile, ListDir, Grep) on the same paths with the same arguments. Each call re-reads from disk, adding latency and I/O overhead with no value — the file content hasn't changed between reads.

Three distinct problems map to "caching in agent runs":

1. **Tool result cache** — avoid re-reading unchanged files (high hit rate, low effort)
2. **LLM response cache** — avoid re-calling the model with identical prompts (low hit rate in production, useful for test replay)
3. **Checkpointing + resume** — save state mid-run to recover from crashes (recovery, not caching)

This ADR addresses problem 1 only. Problems 2 and 3 are documented as evolution paths.

## Decision

Implement a tool result cache for read-only tools in the Runtime's tool execution path.

### Interface (core)

```ts
interface ResultCache<T> {
  get(key: string): T | undefined
  set(key: string, value: T): void
  invalidate(key: string): void
  clear(): void
  has(key: string): boolean
}
```

### Adapter

```ts
class InMemoryResultCache<T> implements ResultCache<T> {
  // Map-based, optional TTL per entry
  // entries expire after cacheTtlMs
}
```

### Tool contract extension

Add a `cacheable` property to the `Tool` interface:

```ts
interface Tool<TArgs = unknown> {
  readonly cacheable: boolean // default false; ReadFile, ListDir, Grep = true
  // ... existing members
}
```

### Runtime integration

In `runtime.ts:executeTools`, before calling `tool.execute()`:

1. Check if `tool.cacheable` is true
2. Compute cache key: `${toolName}:${hash(JSON.stringify(args))}`
3. If cache hit → return cached `ToolResult` (skip execute)
4. If cache miss → call `tool.execute()`, store result in cache
5. Emit `TOOL_CACHE_HIT` / `TOOL_CACHE_MISS` events (new EventType values)

### Invalidation

- `WriteFileTool`, `BashTool` (and any tool with `cacheable: false`) trigger `cache.clear()` — simple but safe.
- Future: granular invalidation by path (e.g., WriteFile invalidates only ReadFile entries for the same path).

### Config

```ts
// Config interface additions
enableToolCache: boolean // default: true
cacheTtlMs: number // default: 300_000 (5 minutes)
```

## Consequences

### Positive

- Reduces redundant I/O during long runs (agents re-read the same files frequently)
- Zero changes to tool implementations — cache is transparent at the runtime level
- `cacheable` flag makes the contract explicit — tools opt in
- Event integration (TOOL_CACHE_HIT/MISS) enables observability of cache effectiveness
- Simple invalidation (clear all on write) is safe; granular invalidation is a future optimization

### Negative

- Memory consumption grows with cache size (bounded by TTL + number of unique paths)
- Stale results if a file changes externally between cache set and hit (mitigated by TTL)
- `cache.clear()` on every write is conservative — clears entries for files that weren't written
- Adds a new concern (caching) to the runtime's tool execution path

## Alternatives Considered

### LLM response cache

Cache model responses for identical (messages, model, options) tuples. Rejected for production — in agentic loops, the message context changes every step (previous tool results are appended), so the hit rate is near zero. Useful only for test replay with `temperature: 0`. Deferred as a testing utility, not a runtime feature.

### Checkpointing + resume

Save `History` + `RuntimeStateMachine` state after each step. On crash, reconstruct state and continue from the last checkpoint. This is the real "long run" feature — it addresses recovery, not performance. Deferred until the pipeline (Fase 14) exists, because checkpointing a multi-agent workflow requires workflow-level state, not just runtime state. See evolution path below.

### Granular invalidation by path

Instead of `cache.clear()`, invalidate only cache entries whose key includes the written path. More precise but requires parsing tool args to extract paths and matching them against cached keys. Rejected for now — the simple clear-all strategy is correct (just over-invalidates). Granular invalidation is a future optimization when the cache grows large enough to matter.

### Cache at the Tool level (inside each tool)

Each read-only tool manages its own cache internally. Rejected — duplicates cache logic across tools, makes cache observability harder (no central event emission), and violates the principle that the runtime orchestrates cross-cutting concerns.

## Evolution Path

1. **Granular invalidation** — when cache size warrants it, parse write tool args to invalidate only affected entries.
2. **Checkpointing + resume** — the real "long run" feature. Requires:
   - `CheckpointStore` interface (JSONL or SQLite)
   - Snapshot of `History` + `RuntimeStateMachine` after each step
   - `Runtime.resume(checkpointId)` method
   - Depends on Fase 14 (pipeline) for workflow-level checkpointing
3. **LLM response cache for testing** — `TestModel` adapter that caches responses by prompt hash. Useful for deterministic test replay without API calls.

## Revert

To revert, remove `ResultCache` interface + `InMemoryResultCache` adapter, remove `cacheable` from `Tool`, remove cache logic from `runtime.ts:executeTools`, remove `enableToolCache`/`cacheTtlMs` from `Config`. Tools continue to work without caching.

## Changelog

- 2026-06-29: Initial draft (proposed)
