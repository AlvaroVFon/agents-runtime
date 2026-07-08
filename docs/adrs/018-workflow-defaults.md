# ADR-018: Workflow SDK Defaults — Agents Inferred from Wire

## Status

Accepted

## Context

The `Workflow` SDK exposed `RouteConfig.routes`, `RouteConfig.fallback`, and `OrchestrateConfig.workers` as required fields. Every call to `route()` or `orchestrate()` forced the user to specify which agents should participate — even when the sensible choice was "all registered agents."

This violated the principle that default workflows should not require agent configuration. The system already knows which agents are available via `Wire`; the SDK should infer them. Later, when custom workflow authoring is mature, explicit configuration can be re-exposed.

As a secondary concern, `RouteConfig` and `OrchestrateConfig` used `string` types for agent name fields, which provided no autocomplete or type safety. Users had to know the exact agent name strings.

## Decision

Add a public `agentsList` getter to `Wire` so `Workflow` can enumerate registered agents. Make `RouteConfig.routes`, `RouteConfig.fallback`, and `OrchestrateConfig.workers` optional. When omitted, the SDK infers sensible defaults:

- **routes**: Each registered agent maps to itself (`{ planner: 'planner', builder: 'builder', explorer: 'explorer', reviewer: 'reviewer' }`)
- **fallback**: `AgentName.EXPLORER`
- **workers**: All registered agent names

Additionally, type all agent name fields in the config interfaces as `AgentName` instead of `string`, giving users IDE autocomplete and compile-time validation.

```typescript
// Before — required config, raw strings
await workflow.route('Review auth', {
  routes: { security: 'reviewer' },
  fallback: 'explorer',
})

// After — optional config, enum values
await workflow.route('Review auth') // defaults
await workflow.route('Review auth', {
  routes: { security: AgentName.REVIEWER },
  fallback: AgentName.EXPLORER,
})
```

## Consequences

### Positive

- Zero-config workflow calls work out of the box
- Type-safe agent names with IDE autocomplete
- Clear migration path: defaults for beginners, explicit config for advanced users
- Dead validation code removed (empty routes/workers checks became unreachable)

### Negative

- Users lose the ability to restrict which agents participate in a workflow — they must pass explicit config if they want to limit the agent pool
- The `agentsList` getter exposes part of Wire's internal state, coupling Workflow to Wire's agent initialization order

## Alternatives Considered

### Keep required config with AgentName enum

Would provide type safety but still force every call to specify agents. Rejected because the primary goal was simplifying the default API, not just type safety.

### Make only workers optional, keep routes required

Routes have no clear default (what category maps to what agent?). Self-mapping (`{ planner: 'planner' }`) is a pragmatic choice — the classifier can still route by analyzing the task against the available agent descriptions. Rejected the asymmetry: both methods should follow the same pattern.

## Revert

Remove the `agentsList` getter from `Wire`, make the config fields required again, and change types back to `string`. Approximately 3 files changed.

## Changelog

- 2026-07-09: Initial draft and acceptance
