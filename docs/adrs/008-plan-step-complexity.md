# ADR-008: Plan Step Complexity — Calibrated Effort Signal for Downstream Agents

## Status

Accepted

## Context

`PlanOutput.steps` (defined in `src/core/agent/agent_output_types.ts`) carries four fields: `id`, `description`, `agent`, and `expectedOutcome`. Once the planner emits a plan, downstream consumers (Builder, Reviewer, and any future orchestration layer) treat every step as equivalent in cost and risk.

This creates two problems:

1. **Effort miscalibration** — the Builder agent has no signal about whether a step is a one-line edit or a multi-file refactor. It allocates the same time, tools, and retries to both. Cheap steps are over-engineered; expensive steps may be under-scoped.

2. **No risk gating in the reviewer** — `ReviewOutputStrategy` already classifies `issues` by `severity` (`critical | high | medium | low`), but the reviewer has no way to weight its scrutiny by the planner's own assessment of step difficulty. A `high`-complexity step should be reviewed more carefully than a `low` one.

The cost of doing nothing is that the planner's domain judgment is discarded the moment the plan leaves its hands. Every consumer re-derives effort from scratch (or doesn't, and just guesses).

## Decision

Add a `complexity` field to each item in `PlanOutput.steps`, typed as a closed union:

```ts
complexity: 'low' | 'medium' | 'high'
```

The field is **required** on every step. It is a self-assessment by the planner, not a measured value. Three buckets are deliberately coarse — finer granularity (T-shirt sizes, Fibonacci) would force the model into false precision and add no decision signal for downstream agents.

### Where the field is declared

- **Type** — `src/core/agent/agent_output_types.ts:12` adds `complexity` to the `PlanOutput.steps` element shape.
- **Prompt template** — `src/core/agent/output_strategies_registry.ts:34` shows the field in the JSON example emitted to the model.
- **System prompt** — `src/core/agent/agent_types.ts:24` instructs the planner to evaluate complexity per step.
- **Tests** — `tests/core/agent/output_parser.test.ts` asserts the parsed value on every plan fixture.

### What this is NOT

- Not a runtime estimate (no wall-clock, no token count, no tool-call forecast). It is a model judgment.
- Not a routing hint. The `agent` field already controls which agent executes the step. Complexity is orthogonal.
- Not validated for ordering. A plan may go `high → low` or any order — the field carries no temporal promise.

## Consequences

### Positive

- **Downstream agents can calibrate** — the Builder can decide retry budget, tool depth, and sub-step planning from a single field.
- **Reviewer weighting is possible** — future work can use `complexity` to bias scrutiny in `ReviewOutputStrategy`.
- **Zero new dependencies** — pure addition to an existing interface; no migration needed for old plans because none exist in the wild yet.
- **Closed union keeps the contract honest** — the LLM cannot emit `trivial` or `massive`; if the taxonomy needs to grow, the change is explicit (type + prompt + ADR).

### Negative

- **Larger prompt payload** — every step in the JSON example now carries one more line. Negligible, but it is a real cost.
- **Model hallucination risk** — a miscalibrated `low` on a genuinely hard step is a self-deception. Mitigated by Reviewer cross-checking, not by this ADR.
- **`validate()` does not yet enforce `complexity`** — the strategy at `output_strategies_registry.ts:12` only checks `objective` and `steps`. A plan missing the field will parse successfully and produce a typed object with `complexity: undefined`. This is a known gap to close in a follow-up.

## Alternatives Considered

### Optional complexity field

Mark `complexity` as `complexity?: 'low' | 'medium' | 'high'`. Rejected because optional fields are silently dropped by every downstream consumer, recreating the original problem. If the planner forgets, the plan looks identical to a plan that consciously chose to omit it.

### Numeric scale (1–5 or Fibonacci)

Finer resolution sounds more precise. Rejected: it forces the model to invent false precision between adjacent integers, and downstream agents have to re-bucket the values anyway. Three buckets match how the reviewer already classifies `severity`.

### Estimated effort in minutes

A wall-clock estimate would be more actionable. Rejected: the planner has no ground truth for execution time and would guess. A self-assessed complexity class is a more honest signal than a fake number.

### Derived at runtime from `description` length or `agent` type

Compute complexity heuristically after parsing. Rejected: the planner has context the post-processor does not (intent, dependencies between steps, prior conversation). A derived value would be strictly worse than asking the planner.

## Revert

To revert:

- Remove `complexity` from the `PlanOutput.steps` shape in `agent_output_types.ts`.
- Drop the `"complexity": "low | medium | high"` line from the JSON example in `output_strategies_registry.ts:34`.
- Remove `complexity` references from `tests/core/agent/output_parser.test.ts` and the `complexity` clauses in the PLANNER system prompt.
- Downstream agents that start reading `complexity` must be updated in lockstep — the field is currently unused at runtime, so reverting is safe today but may not stay that way.

## Changelog

- 2026-06-30: Initial draft and acceptance
