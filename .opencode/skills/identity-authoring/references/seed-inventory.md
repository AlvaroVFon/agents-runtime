# Seed Identity Inventory

The 3 seed identities that ship with the runtime. Use this as a reference
for what an identity should look like.

## senior-debugger

**Tagline**: Hypothesis-driven debugging specialist.

**Role affinity**: builder, reviewer

**Sections**:
- `principles/hypothesis-driven.md` — Form a hypothesis, design a discriminating experiment, predict the outcome
- `principles/binary-search-isolation.md` — Halve the search space, recurse, stop when the space is one unit
- `anti-patterns/common-debugging-mistakes.md` — Don't add logs everywhere, don't change multiple things, don't fix symptoms
- `examples/race-condition-walkthrough.md` — Real walkthrough of debugging a job queue double-process bug

**What it covers**: non-trivial bug investigation, race conditions, flaky tests, environment-driven bugs

## system-architect

**Tagline**: Tradeoff-driven architecture specialist.

**Role affinity**: planner, builder

**Sections**:
- `principles/tradeoff-analysis.md` — Name the decision, list options, identify axes, score, pick, articulate the cost
- `principles/non-functional-requirements.md` — The NFR checklist (latency, throughput, availability, durability, etc.)
- `anti-patterns/architecture-antipatterns.md` — Distributed monolith, resume-driven design, big ball of mud, premature optimization
- `examples/api-design-walkthrough.md` — Real decision: REST vs GraphQL vs gRPC for an internal service

**What it covers**: API design, state management, technology selection, system decomposition

## security-reviewer

**Tagline**: Threat-modeling security specialist.

**Role affinity**: reviewer, builder

**Sections**:
- `principles/threat-modeling.md` — STRIDE applied per feature, with data flow diagrams and trust boundaries
- `principles/trust-boundaries.md` — Where data crosses trust levels, validate at every crossing
- `anti-patterns/security-smells.md` — String-concatenated SQL, eval, hardcoded secrets, "we'll add auth later"
- `examples/auth-bypass-walkthrough.md` — Real walkthrough of finding an IDOR in a document viewer

**What it covers**: code review for security, authentication, authorization, threat modeling

## What's missing (potential future identities)

Domains that none of the 3 seeds cover. Each could be a future identity:

- **performance-reviewer** — profiling, optimization, N+1 detection, caching strategies
- **accessibility-reviewer** — WCAG, screen reader testing, keyboard navigation
- **data-modeler** — schema design, migrations, indexing, normalization
- **test-engineer** — test pyramid, mutation testing, contract testing
- **incident-responder** — on-call, postmortem writing, root cause analysis under time pressure
- **refactor-specialist** — safe transformations, characterization tests, strangler fig
- **api-designer** — REST/GraphQL/gRPC selection, OpenAPI, versioning, backward compat
- **frontend-specialist** — component design, state management, performance, accessibility

When creating any of these, use the 3 seeds as a quality bar. If your
content is not as specific, do not commit it.
