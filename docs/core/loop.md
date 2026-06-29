# Loop

**Responsibility**: Top-level orchestration contract that drives a task to completion — start, step, and finish.

**Role in the system**: The `Loop` interface separates execution strategy from the runtime. `StepLoop` implements the standard single-agent loop: it calls `runtime.start()`, then steps until `shouldContinue` is false, then finishes. `PlanBuildReviewLoop` implements a 3-stage pipeline: Planner → Builder → Reviewer with approval loop; if the reviewer rejects the build, the builder retries with feedback (up to `maxReviewCycles`). Both use `Runtime.switchAgent()` to change the active agent mid-run without resetting history.

**Dependencies**: `RuntimeResult`
