# ADR-017: Agent Consolidation — Reduce to Six Pre-Registered Agents

## Status

Accepted

## Context

The system had seven `AgentName` values but only five were pre-registered in `AgentsWire`. Three agents — `BUILDER`, `EXPLORER`, and `GENERAL` — all produced `OutputKind.GENERAL` with the same JSON schema. `GENERAL` was a strict superset of `BUILDER` in tools, making it redundant. Additionally, `OutputKind.ROUTE` and `OutputKind.ORCHESTRATE` existed as types, strategies, and validators, but the SDK's `route()` and `orchestrate()` methods used `OutputKind.GENERAL` instead — the routing and orchestration logic was tool-based (via `delegate_agent`), not output-based.

Keeping dead strategies, unused output kinds, and overlapping agent definitions created confusion and maintenance burden. Newcomers had to understand why `RouteOutput` existed when it was never instantiated.

## Decision

Eliminate the `GENERAL` agent and fold its capabilities into `BUILDER`. Remove `OutputKind.ROUTE`, `OutputKind.ORCHESTRATE`, and their associated strategies and types. Map `CLASSIFIER` and `ORCHESTRATOR` to `OutputKind.GENERAL` in the `AGENT_OUTPUT_KIND` table.

The six pre-registered agents are now:

| Agent        | Tools                                   | Output schema         |
| ------------ | --------------------------------------- | --------------------- |
| CLASSIFIER   | delegate, identity, read, list, grep    | `RouteOutput`         |
| ORCHESTRATOR | delegate, identity, read, list, grep    | `OrchestrationOutput` |
| PLANNER      | read, list, grep, identity              | `PlanOutput`          |
| BUILDER      | read, write, list, grep, bash, identity | `GeneralOutput`       |
| EXPLORER     | list, read, grep, identity              | `GeneralOutput`       |
| REVIEWER     | read, list, grep, identity              | `ReviewOutput`        |

`CLASSIFIER` and `ORCHESTRATOR` were previously created dynamically by the SDK with `OutputKind.GENERAL`. After ADR-019 restored the `ROUTE` and `ORCHESTRATION` output kinds, both agents are now fully pre-registered in `AgentsWire` with their dedicated output contracts and the `delegate_agent` tool. The SDK's `Workflow.route()` and `Workflow.orchestrate()` methods no longer construct ad-hoc agents — they use the registered instances directly.

## Consequences

### Positive

- Reduced from 5 to 6 pre-registered agents — classifier and orchestrator are now first-class citizens
- No dead strategies or unused output kinds in the registry
- Builder now has full tool access (read, write, list, grep, bash), making it the single "general purpose" build agent
- RouteOutput and OrchestrateOutput no longer confuse readers — delegation is clearly tool-based
- SDK no longer constructs ad-hoc agents — `route()` and `orchestrate()` use the registered instances, reducing code complexity

### Negative

- Builder can now explore (list_dir, grep), which may waste tokens on build-only workflows
- Removing GENERAL from the enum and identity types breaks backwards compatibility for any external code referencing `AgentName.GENERAL` or `IdentityRole 'general'`
- CLASSIFIER and ORCHESTRATOR pre-registration means any change to their tool lists requires updating `AgentsWire` rather than being localized to the SDK

## Alternatives Considered

### Keep General and Builder separate

General existed as the "full access" agent and Builder as the "restricted build" agent. Keeping both would maintain separation of concerns. Rejected because General was a strict superset with the same output schema — the separation was behavioral only, enforced by system prompts, which is too weak to justify two agents.

### Keep RouteOutput and OrchestrateOutput for future use

The types and strategies could be used if the SDK ever switches to output-based routing. Rejected because tool-based delegation via `delegate_agent` is the chosen pattern (ADR-015), and holding dead code "just in case" violates YAGNI.

## Revert

Restore `AgentName.GENERAL` in the enum, add back `GENERAL` entry in `AgentsWire`, revert Builder's tool list to exclude `list_dir` and `grep`, restore `OutputKind.ROUTE` and `OutputKind.ORCHESTRATE`, re-add `RouteOutputStrategy` and `OrchestrateOutputStrategy`, remove CLASSIFIER and ORCHESTRATOR from `AgentsWire`, and update `AGENT_OUTPUT_KIND` mapping. Approximately 8 files changed.

## Changelog

- 2026-07-10: CLASSIFIER and ORCHESTRATOR pre-registered in `AgentsWire` with `delegate_agent` tool; SDK no longer constructs ad-hoc agents
- 2026-07-09: Initial draft and acceptance
- 2026-07-09: ROUTE and ORCHESTRATION output kinds restored by ADR-019 (the agent consolidation to four pre-registered agents remains in effect)
