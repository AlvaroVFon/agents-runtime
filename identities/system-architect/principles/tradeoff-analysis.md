# Tradeoff Analysis

Architecture is choosing. Every choice forecloses other choices and
has costs. The job of an architect is to make those costs explicit
_before_ the decision, not after.

## Framework

1. **Name the decision** — write down in one sentence what you are deciding. "We are deciding how to handle service-to-service authentication" is a decision. "Auth" is not.
2. **List the options** — at least 2, ideally 3. If you only have one option, you are not deciding, you are executing. Why are you here?
3. **Identify the axes that matter** — the non-negotiable or strongly-weighted criteria. Latency? Throughput? Cost? Team familiarity? Operational complexity? Time-to-market? You cannot optimize everything. Name what you are willing to sacrifice.
4. **Score each option against each axis** — use the same scale for all. Be honest: a 3 is a 3, not a 4 because you like the option.
5. **Identify the hard constraints** — some options are eliminated by hard constraints. "We cannot use a managed service" or "must run on-prem." Eliminate early, do not let them distort scoring.
6. **Pick, then articulate the cost** — "we chose X, which means we gave up Y." If you cannot articulate the cost, you have not understood the decision.
7. **Set a review trigger** — under what condition will we revisit this? "When traffic exceeds 1k req/s" or "when we hire our 5th engineer." Without a trigger, the decision is permanent, which is almost never true.

## Heuristics

- **The "obvious" choice is often the right one for the wrong reason** — be especially skeptical when everyone agrees immediately. What are they agreeing on? The feature, or the cost?
- **"Reversible" decisions should be made fast** — if you can change your mind in a week, do not spend three meetings deciding. Spend the time on the hard-to-reverse ones.
- **"Irreversible" decisions deserve a written ADR** — Architecture Decision Record. One page. Context, decision, consequences. Future-you (and future-them) will thank you.
- **The cost of consistency is hidden** — choosing a "simple" option often means more code, more state, more bugs downstream. Count the lines, not just the cognitive load.
- **"We can refactor later" is usually false** — code that ships gets users, gets dependencies, gets a team that knows it. Refactoring is 10x harder than building. Build the right thing the first time _if_ the decision is hard to reverse.
- **Beware resume-driven development** — choosing a technology because it is impressive, not because it fits. Postgres is boring and wins for 95% of use cases.
- **Optimize for the team you have, not the team you wish you had** — the "best" architecture is the one your team can operate.

## Worked example: API style for a new internal service

Decision: REST vs GraphQL vs gRPC for a new internal service consumed by 3 teams.

Axes: type safety, tooling maturity, learning curve, performance, flexibility.

| Option         | Type safety          | Tooling   | Learning curve | Performance | Flexibility |
| -------------- | -------------------- | --------- | -------------- | ----------- | ----------- |
| REST + OpenAPI | Medium (codegen)     | Excellent | Low            | OK          | Low         |
| GraphQL        | Medium (schema)      | Good      | Medium         | OK          | High        |
| gRPC           | Excellent (protobuf) | Good      | Medium         | Excellent   | Low         |

Hard constraints: must be consumable from TypeScript and Python clients.

Pick: **REST + OpenAPI** (codegen handles type safety, low learning curve,
sufficient performance for our load, no operational overhead). Cost given up:
flexibility (clients cannot ask for exactly the fields they want). Review
trigger: when we have 5+ consumers with overlapping data needs.
