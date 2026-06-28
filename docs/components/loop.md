# Loop

**Responsibility**: Top-level orchestration contract that drives a task to completion — start, step, and finish.

**Role in the system**: The `Loop` interface separates execution strategy from the runtime. `StepLoop` implements it: it calls `runtime.start()`, then steps until `shouldContinue` is false, then finishes. This allows different loop strategies (iterative, retry, parallel) without changing the Runtime.

**Dependencies**: `RuntimeResult`
