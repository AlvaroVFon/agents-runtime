# PlanBuildReviewLoop — reference

## Workflow

1. **Plan** — `Runtime.start(AgentName.PLANNER)`. The agent returns a
   JSON `PlanOutput` (`reasoning`, `objective`, `steps[]`). If the
   `PlanOutput` is not parseable the loop emits `WORKFLOW_ERROR` and
   finishes with `StopReason.ERROR`.
2. **Build** — `Runtime.switchAgent(AgentName.BUILDER)` (one
   `AGENT_SWITCH` event). The agent returns a free-form build output;
   the loop stores the latest one.
3. **Review** — `Runtime.switchAgent(AgentName.REVIEWER)`. The agent
   returns a JSON `ReviewOutput` (`approved`, `feedback`, `issues[]`).
4. **Decision**:
   - `approved === true` → emit `WORKFLOW_COMPLETE` and finish with
     `StopReason.COMPLETED` and the last build output.
   - `approved === false` → feed `feedback` back to the next Builder
     iteration and re-run Build + Review.
   - `maxReviewCycles` reached → finish with
     `StopReason.MAX_ITERATIONS` and the last build output.

## Event sequence per `execute()` call

```
WORKFLOW_START
  RUNTIME_START, AGENT_START
  WORKFLOW_STEP_START step="plan"
    AGENT_STEP, MODEL_REQUEST, MODEL_RESPONSE, ...
  WORKFLOW_STEP_DONE step="plan" result="plan ready (N steps)"
  AGENT_SWITCH from=planner to=builder
  WORKFLOW_STEP_START step="build"
    AGENT_STEP, MODEL_REQUEST, MODEL_RESPONSE, TOOL_START/COMPLETE, ...
  WORKFLOW_STEP_DONE step="build" result="build output (N chars)"
  AGENT_SWITCH from=builder to=reviewer
  WORKFLOW_STEP_START step="review"
    AGENT_STEP, MODEL_REQUEST, MODEL_RESPONSE, ...
  WORKFLOW_STEP_DONE step="review" result="approved" | "rejected (N chars feedback)"
  [if approved]   WORKFLOW_COMPLETE totalSteps=3 + cycle*3
  [if exhausted]  WORKFLOW_COMPLETE totalSteps=3 * maxReviewCycles
  [on parse fail] WORKFLOW_ERROR error=<message>
  AGENT_COMPLETE, RUNTIME_STOP
```

`workflowId` is a fresh `randomUUID()` per `execute()` call.
`sessionId` is read from `Runtime.getSessionId()` and embedded in
every `WORKFLOW_*` event's `EventContext` for correlation with the
Runtime timeline.

## Configuration

- `maxReviewCycles` (default `3`) — number of Build→Review cycles
  before giving up. Higher for tasks that need more iteration;
  `1` for a one-shot review.
- `eventBus` (default no-op) — used to emit `WORKFLOW_*` events.
  The Wire injects the real `EventBusAdapter` + `FileEventStore`.
  With the no-op bus the loop emits nothing; useful for unit tests
  that don't care about the timeline.

## Edge cases

- If a reviewer JSON has no `feedback` field, the loop uses
  `review.feedback?.length ?? 0` so a malformed response does not
  crash the loop.
- If the builder output is not parseable as JSON, the loop treats it
  as a raw string and continues.
- A failure in the inner Runtime (e.g. the model is not reachable)
  throws out of `execute()`; the outer `try/catch` emits
  `WORKFLOW_ERROR` and re-throws so the caller sees the original
  cause.

## See also

- `docs/core/loop.md` — the `Loop` interface
- `docs/adrs/010-event-ownership.md` — the matrix that pins the
  `WORKFLOW_*` ↔ Loop ownership
- `tests/integration/event_ownership.test.ts` — guardrail test
- `src/core/loop/plan_build_review_loop.ts` — implementation
