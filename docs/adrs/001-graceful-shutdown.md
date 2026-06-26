# ADR-001: Graceful Shutdown — Fire & Forget

## Status

Accepted

## Context

Runtime exposes `cancel()` which aborts the `ExecutionContext` (via `AbortController`), but there is no formal `stop()` method that:

1. Cancels the current execution
2. Cleans up the runtime state
3. Returns a `RuntimeResult` with the accumulated state at shutdown time

Callers must manually catch the error thrown by `step()` on cancellation and decide what to do. There is no standard way to shut down and get a result.

The `AbortSignal` propagation to `agent.execute()` and downstream to the LLM provider is already in place. The missing piece is the lifecycle method that orchestrates cancellation + state cleanup + result emission.

## Decision

Implement `stop(): RuntimeResult` as a **synchronous** method (fire & forget):

```ts
stop(): RuntimeResult {
  this.executionContext.cancel()
  this.eventBus.emit(EventType.RUNTIME_STOP, {}, this.eventContext)

  const finalState = this.stateMachine.getState()
  const durationMs = finalState.startTime !== null ? Date.now() - finalState.startTime : 0

  this.stateMachine.setIdle()

  return {
    output: '',
    stopReason: StopReason.CANCELLED,
    iterations: finalState.currentIteration,
    toolCallsExecuted: finalState.toolCallsExecuted,
    usage: { ...finalState.accumulatedUsage },
    durationMs,
  }
}
```

Key characteristics:

- **Synchronous**: `stop()` does NOT `await` the in-flight `step()`. The cancel is fire-and-forget. Any error from an in-flight `step()` propagates separately to the caller.
- **Idempotent-ish**: calling `stop()` while not running will throw (same pattern as `finish()`).
- **State cleanup**: sets status to `IDLE`, allowing subsequent `start()` calls.
- **Fast and simple**: ~15 lines, no changes to `RuntimeStateMachine` or `ExecutionContext`.

## Consequences

### Positive

- Simple implementation (~15 lines)
- No new state machine status needed
- `stop()` is usable at any point during execution (after any `step()`)
- Consistent with `finish()` — same return type, same emission pattern
- Enables the standard loop pattern: `while (result.shouldContinue) result = await step(); const final = stop()`

### Negative

- If `step()` is in-flight when `stop()` is called, its error (`Runtime was cancelled`) is not caught by `stop()`. The caller must handle both `stop()` return and the rejected `step()` promise.
- The returned `RuntimeResult` reflects the last completed iteration, not the aborted one. The in-flight iteration's work is lost.
- No timeout on cancel: if the provider ignores the `AbortSignal`, the in-flight `step()` may never resolve.

## Alternatives Considered

### Async stop() with wait

Await the in-flight `step()` promise before returning. More correct for server environments but requires storing a `currentStep` promise reference and handling edge cases (no step in flight, step already resolved). Rejected as over-engineering for the current project stage.

### New RuntimeStatus.STOPPING

Add a dedicated status to the state machine. Rejected — the `ERROR` status and `isCancelled` check already cover the shutdown signal. Adding a status with no behavioral difference is premature.

## Revert

To revert, delete `stop()` from `Runtime` and restore the previous pattern where callers rely solely on `cancel()` + manual error handling. No other changes are needed — the `AbortSignal` infrastructure remains.

## Changelog

- 2026-06-26: Initial draft and acceptance
