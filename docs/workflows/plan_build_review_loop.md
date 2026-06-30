# PlanBuildReviewLoop

**Responsibility**: A `Loop` implementation that drives a task through a 3-stage pipeline (Planner → Builder → Reviewer) with a bounded approval loop, emitting `WORKFLOW_*` events for each stage transition.

**Role in the system**: The second `Loop` implementation shipped after `StepLoop`. It activates the multi-stage orchestration by using `Runtime.switchAgent()` to swap the active agent without resetting history, and emits the workflow-level events that complement the Runtime's per-execution events. A run finishes with `StopReason.COMPLETED` on reviewer approval, `StopReason.MAX_ITERATIONS` after `maxReviewCycles` rejection rounds (default 3), or `StopReason.ERROR` on a non-parseable planner output.

**Dependencies**: `Runtime`, `Loop` interface, `EventBus`, `AgentName.{PLANNER, BUILDER, REVIEWER}`, `PlanOutput`, `ReviewOutput`

See `docs/workflows/plan_build_review_loop.reference.md` for the event
sequence, configuration, and edge cases.
