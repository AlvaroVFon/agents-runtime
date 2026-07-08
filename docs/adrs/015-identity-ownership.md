# ADR-015: Identity Ownership — Agent-Level Stack with Wire-Level Wiring

## Status

Accepted

## Context

ADR-014 proposed a pushdown identity stack with dynamic system prompt injection.
The design placed `IdentityContext` in the `Runtime` constructor: the Runtime read
the stack on every `executeAgent()` call and passed an `extraSystem` string to
`Agent.execute()`.

During pre-implementation review we identified a tighter ownership model. The
identity stack defines WHO the agent is and HOW it reasons — an agent-level
concern, not an execution-orchestration concern. Injecting identity into the
Runtime couples the execution engine to a specific feature and widens the
`Agent.execute()` signature with a parameter that most callers would not use.

The ADR-014 design also introduced a subtle coupling: `ToolName.ASSUME_IDENTITY`
had to be replaced with `PUSH_IDENTITY` + `POP_IDENTITY` in every agent's tool
list, and the Runtime gained a dependency on `IdentityContext` that most
executions would never exercise.

We decided to revisit the ownership layer before writing a single line of code.

## Decision

The `IdentityContext` is created by `Wire` (composition root) and injected into
**every Agent instance** and into the identity tools (`push_identity`,
`pop_identity`). The Runtime is completely unaware of identity.

### Architecture

```
Wire (composition root)
  └── new IdentityContext()
        ├──→ [same instance] → PushIdentityTool, PopIdentityTool (mutators)
        └──→ [same instance] → Agent (reader — enriches system prompt)
```

### Agent owns enrichment

`Agent.execute()` reads `IdentityContext.all()` internally. When the stack is
non-empty, it appends an identity block to the system prompt:

```ts
// Inside SimpleAgent.execute()
const identityBlock = this.identityContext.isEmpty
  ? ''
  : formatIdentityStack(this.identityContext.all)

const systemContent = identityBlock ? `${this.system}\n\n${identityBlock}` : this.system
```

The `Agent.execute()` signature stays unchanged:

```ts
execute(messages: Message[], model: Model, signal?: AbortSignal): Promise<AgentResult>
```

No `extraSystem` parameter. No widening of the interface.

### Shared instance, no coupling

Wire creates a **single** `IdentityContext` instance and passes it to every
Agent constructor. Because all agents share the same mutable stack:

- `Runtime.switchAgent()` preserves identity state automatically
- No sync mechanism needed between agents
- The identity stack survives agent switches by design

### Tools are the only mutators

- `push_identity` — receives `IdentityRegistry` + `IdentityContext`, pushes an
  entry onto the stack
- `pop_identity` — receives `IdentityContext`, pops from the stack
- `load_identity_section` — unchanged, still reads from the registry

The Agent never pushes or pops. It only reads.

### Wire changes

```
Wire
  ├── new IdentityContext()
  ├── new IdentitiesWire(config, paths, identityContext)
  │     → PushIdentityTool(registry, identityContext)
  │     → PopIdentityTool(identityContext)
  │     → LoadIdentitySectionTool(registry)  // unchanged
  ├── new AgentsWire(tools, catalog, identityContext)
  │     → each Agent receives identityContext in constructor
  └── new Runtime(…)  // no identity context, no change
```

### Identity stack lifecycle

`IdentityContext` is created once per `Wire` instance. The stack does not
reset between `Runtime.start()` calls — identity is a session-level concern.
When a new `Wire` is created (new session), the stack starts empty.

## Consequences

### Positive

- **Runtime stays clean.** No dependency on identity, no new constructor
  parameter, no change to the code path. Identity is zero-cost when not used.
- **Agent interface unchanged.** `execute()` does not grow an `extraSystem`
  parameter that only one caller would use. No dead parameter in tests.
- **Agent switching is free.** All agents share the same `IdentityContext`
  instance. Switch doesn't need synchronization — the stack is already there.
- **Clear ownership boundary.** Tools mutate, Agent reads, Wire wires.
  No role overlaps, no surprising dependencies.
- **Follows existing patterns.** `SystemPromptBuilder` already enriches the
  system prompt at wire time with the static identity catalog. The Agent now
  enriches it dynamically from the identity stack. Same layer, same concern.

### Negative

- `SimpleAgent` (and any other Agent implementation) gains `IdentityContext` as
  a constructor dependency. All agents must accept it, even if they never use
  identity features. Acceptable: the dependency is a single optional-feeling
  interface, and `isEmpty` makes it a no-op when not used.
- The identity stack is shared mutable state. If two Runtime instances share
  agents (not currently possible), they would see each other's stack changes.
  Acceptable: Wire creates one IdentityContext per session, and agents are
  scoped to a single Wire instance.
- Slightly more complex wiring than ADR-014 (IdentityContext must reach every
  Agent constructor instead of a single Runtime parameter). Trades simplicity
  in one place for cleanness in another.

## Alternatives Considered

### Runtime-owned injection (ADR-014 approach)

Runtime receives `IdentityContext`, enriches system prompt on every
`executeAgent()`, passes `extraSystem` to the Agent.

**Rejected.** Couples Runtime to identity, widens `Agent.execute()`, and the
Runtime gains a concern that does not belong to execution orchestration. The
mental model is wrong: Orchestration vs. identity are separate layers.

### Identity as a pipeline step

A middleware layer between Runtime and Agent that reads `IdentityContext` and
enriches the call.

**Rejected.** Adds indirection without value. The Agent is the natural owner —
it already manages the system prompt. Wrapping it in a pipeline step would
hide the identity concern behind a generic abstraction, making the flow harder
to follow without reducing coupling.

### Tool-only (no system prompt injection)

Identity lives exclusively in conversation history as tool results. The model
must remember its identity from a `push_identity` call earlier in the session.

**Rejected.** Identity context decays with conversation growth. The entire value
of the identity system depends on the agent reasoning _within_ the identity's
framework — if the identity scrolls out, the agent reverts to base behaviour.
This was the original ADR-006 model and the gap that ADR-014 sought to close.

## Revert

1. Remove `IdentityContext` from `SimpleAgent` constructor and `Agent` interface
   (if it was added there)
2. Remove identity block enrichment from `Agent.execute()`
3. Remove `PushIdentityTool` and `PopIdentityTool`; restore `AssumeIdentityTool`
4. Revert `IdentitiesWire`, `AgentsWire`, `Wire` to ADR-006 wiring
5. Remove `identity_context.ts`
6. This ADR → mark as `Deprecated`; ADR-014 restored to `Accepted`
7. Update `ROADMAP.md` and restore tasks

## Changelog

- 2026-07-08: Accepted. Supersedes ADR-014.
