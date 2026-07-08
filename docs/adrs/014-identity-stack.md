# ADR-014: Identity Stack — Pushdown Identities with Dynamic System Prompt Injection

## Status

Superseded by ADR-015

## Context

ADR-006 implemented identities as two informational tools (`assume_identity` + `load_identity_section`) with no runtime state tracking. The tools return markdown text that the agent reads as tool results, but the runtime itself has no concept of an "active identity." The system prompt is baked at wire time and never changes.

This design has proven limitations:

- **No current-identity state.** The runtime cannot know what identity the agent operates under. Identity context lives only in conversation history, where it competes with tool results and user messages for visibility.
- **One identity per session.** The agent cannot layer multiple reasoning frameworks. A `senior-debugger` investigating a bug cannot temporarily overlay a `security-reviewer` perspective without losing the first identity.
- **Identity context decays.** In long sessions, the `assume_identity` tool result scrolls out of the context window. The agent loses awareness of its own identity.
- **No stacking semantics.** There is no way to push a temporary identity, work under it, and pop back to the previous one. This prevents patterns like "investigate as senior-debugger, then review findings as security-reviewer."

Meanwhile, the surface-level tools work well — `load_identity_section` is healthy, the `FileIdentityRegistry` is solid, and the identity catalog works. What is missing is the **runtime plumbing**: a stateful identity stack and dynamic system prompt injection.

## Decision

Replace `assume_identity` with a stack-based identity system. The runtime tracks identity state and injects the active identity stack into the system prompt on every model call.

### Architecture

```
IdentityContext (core)
  └── stack: IdentityStackEntry[]
  └── push(entry), pop(), current, all, isEmpty

Wire
  ├── IdentityContext ──→ PushIdentityTool, PopIdentityTool (mutators)
  └── IdentityContext ──→ Runtime (reader for system prompt)
```

### IdentityContext

A new core module at `src/core/identities/identity_context.ts`:

```ts
interface IdentityStackEntry {
  name: string
  tagline: string
  description: string
  roleAffinity: IdentityRole[]
}

class IdentityContext {
  push(entry: IdentityStackEntry): void
  pop(): IdentityStackEntry | undefined
  get current(): IdentityStackEntry | undefined
  get all(): readonly IdentityStackEntry[]
  get isEmpty(): boolean
}
```

### Tools

- **`push_identity`** — Replaces `assume_identity`. Fetches the manifest from `IdentityRegistry`, pushes an `IdentityStackEntry` onto `IdentityContext`, returns `→ **<name>** — <tagline>\n\nAvailable sections: ...`.
- **`pop_identity`** — New. Pops from `IdentityContext`, returns `← Popped <name>. Returned to <previous name>.` or `← No identities remain active.`
- **`load_identity_section`** — Unchanged. Still takes `{name, section}` and returns markdown content. The model should know which identities are active from the system prompt.

### Dynamic System Prompt Injection

In `Runtime.executeAgent()`, before calling the model:

```
if (!identityContext.isEmpty) {
  identityBlock = formatIdentityStack(identityContext.all)
  // Shows the full stack with → marker on the active (top) entry
  // Appended to base system prompt via extraSystem parameter
}
```

`SimpleAgent.execute()` gains an optional `extraSystem?: string` parameter. When provided, it is appended to the base system prompt before the model call:

```
const systemContent = extraSystem
  ? `${this.system}\n\n${extraSystem}`
  : this.system
```

The identity block is rendered as:

```
## Active Identities

You have the following reasoning identities active
(most specific on top):

→ **system-architect** — Tradeoff-driven architecture specialist.
  **security-reviewer** — Security-conscious code reviewer.

Call load_identity_section with name and section
for detailed principles, anti-patterns, or examples.
```

This block is regenerated on every call — it always reflects the current stack state.

### Migration

- `ToolName.ASSUME_IDENTITY` → removed, replaced by `ToolName.PUSH_IDENTITY` + `ToolName.POP_IDENTITY`
- `assume_identity_tool.ts` → deleted
- `push_identity_tool.ts` + `pop_identity_tool.ts` → created
- `AgentInterface` remains stable (extraSystem is additive to `execute()`)
- All agent tool lists updated to include `PUSH_IDENTITY` and `POP_IDENTITY`

## Consequences

### Positive

- **Runtime knows the active identity.** The system prompt always reflects current identity state, even across long sessions and context window rotations.
- **Stack semantics enable multi-identity reasoning.** Push a specific identity for a subtask, pop back to the broader one.
- **System prompt injection is reliable.** Identity block is regenerated per model call — never stale, never scrolled out.
- **Zero changes to the identity data layer.** `IdentityRegistry`, `FileIdentityRegistry`, `IdentityManifestValidator`, and all identity content files are untouched.
- **Backward-compatible tool surface.** The agent community loses no capability: `push_identity` without args still lists the catalog, `load_identity_section` still works.

### Negative

- Each model call incurs a small overhead to render the identity block (negligible — a string join).
- More complex than v1 tool-only approach. Three components to change: tools, agent, runtime.
- Concurrent tool call execution (Promise.all in Runtime) means push/pop should happen in separate steps — the model must not call both in the same tool batch.
- `SimpleAgent` gains a parameter on `execute()`, widening the interface slightly.

## Alternatives Considered

### Tool-result-only (no system prompt injection)

Identity lives exclusively in tool results. The agent reads the profile, then the model must remember it. No runtime changes required.

**Rejected.** Identity context decays as the conversation grows. The entire value of the identity system depends on the agent reasoning _within_ the identity's framework — if the identity scrolls out, the agent reverts to its base system prompt. This defeats the purpose.

### Set/reset (no stack)

Replace `assume_identity` with `set_identity(name)` and `clear_identity()`. Only one identity active at a time.

**Rejected.** Loses the nesting capability. A key use case is "investigate broadly as identity A, then temporarily overlay identity B for this specific check." A stack is the natural model for this.

### Identity as user message injection

Inject identity context as a `{role: "system"}` message in the history array, rather than modifying the system prompt.

**Rejected.** Mixes identity injection with conversation history. The system prompt is the correct place for identity — it is always visible to the model, survives context window trimming, and is semantically the right layer (identity is WHO the agent is, not WHAT was said).

## Revert

To revert, undo the following in order:

1. Restore `assume_identity_tool.ts` from git (or reimplement from ADR-006)
2. Remove `push_identity_tool.ts`, `pop_identity_tool.ts`
3. Revert `SimpleAgent.execute()` signature (remove `extraSystem`)
4. Revert `Runtime.executeAgent()` (remove identity block injection)
5. Remove `IdentityContext` from `Wire`, tools, and Runtime
6. Delete `identity_context.ts`
7. Restore `ToolName.ASSUME_IDENTITY`, remove `PUSH_IDENTITY` and `POP_IDENTITY`
8. Restore `ToolDescription.ASSUME_IDENTITY`, remove new descriptions
9. Revert agent tool lists in `AgentsWire`
10. Revert tests: restore `assume_identity_tool.test.ts`, remove new test files
11. Update `ROADMAP.md`: mark ADR-006 back to Accepted, mark ADR-014 as Deprecated

## Changelog

- 2026-07-08: Accepted. Supersedes ADR-006.
- 2026-07-08: Superseded by ADR-015. Identity ownership moved from Runtime to Agent layer.
