# Tasks: Identity Ownership — Agent-Level Stack with Wire-Level Wiring

Implements ADR-015. Supersedes tasks in `014-identity-stack-tasks.md`.

## Review Workload Forecast

| Field                   | Value                            |
| ----------------------- | -------------------------------- |
| Estimated changed lines | ~500-600 (additions + deletions) |
| 400-line budget risk    | Medium                           |
| Chained PRs recommended | No                               |
| Suggested split         | Single PR                        |
| Delivery strategy       | single-pr                        |

## Phase 1: Identity Stack Core Module

- [ ] 1.1 Create `src/core/identities/identity_context.ts` with `IdentityStackEntry` interface and `IdentityContext` class (push, pop, current, all, isEmpty)
- [ ] 1.2 Add `IdentityStackEntry` type sharing — either in `identity_types.ts` or in `identity_context.ts`
- [ ] 1.3 Write unit tests in `tests/core/identities/identity_context.test.ts`:
  - push adds entry, current returns top, all returns full stack
  - pop removes and returns top, pop on empty returns undefined
  - isEmpty returns correct state
  - all is read-only (defensive copy or ImmutableArray)

## Phase 2: PushIdentityTool

- [ ] 2.1 Create `src/core/tool/push_identity_tool.ts`:
  - Constructor receives `IdentityRegistry` + `IdentityContext`
  - No args (`{}`) → lists catalog (like current `assume_identity`)
  - `{name: "X"}` → fetches manifest via registry, pushes `IdentityStackEntry` to `IdentityContext`, returns confirmation + tagline + available sections
- [ ] 2.2 Update `ToolName` enum in `tool_types.ts`: remove `ASSUME_IDENTITY`, add `PUSH_IDENTITY` and `POP_IDENTITY`
- [ ] 2.3 Update `ToolDescription` enum in `tool_types.ts`: update descriptions
- [ ] 2.4 Write unit tests in `tests/core/tool/push_identity_tool.test.ts`:
  - catalog mode (no args) lists available identities
  - profile mode pushes to context and returns confirmation
  - unknown identity returns error
  - parse errors handled gracefully

## Phase 3: PopIdentityTool

- [ ] 3.1 Create `src/core/tool/pop_identity_tool.ts`:
  - Constructor receives `IdentityContext`
  - Pops from stack, returns `← Popped <name>. Returned to <previous name>.` or `← No identities remain active.`
- [ ] 3.2 Write unit tests in `tests/core/tool/pop_identity_tool.test.ts`:
  - pop returns confirmation with previous identity
  - pop on empty stack returns appropriate message
  - pop on stack with one entry returns "no identities remain"

## Phase 4: Agent-Level Identity Injection

- [ ] 4.1 Add `IdentityContext` as constructor parameter to `SimpleAgent`:
  ```ts
  constructor(
    name: AgentName,
    system: string,
    description: string,
    tools: Tool[],
    outputKind: OutputKind,
    outputParser: OutputParser,
    identityContext: IdentityContext,  // ← new
  )
  ```
- [ ] 4.2 Modify `SimpleAgent.execute()` to enrich system prompt internally:
  ```ts
  const identityBlock = this.identityContext.isEmpty
    ? ''
    : formatIdentityStack(this.identityContext.all)
  const systemContent = identityBlock ? `${this.system}\n\n${identityBlock}` : this.system
  ```
- [ ] 4.3 Create `formatIdentityStack()` as a module-level function in `identity_context.ts` (or a separate helper). Renders:

  ```
  ## Active Identities

  You have the following reasoning identities active
  (most specific on top):

  → **system-architect** — Tradeoff-driven architecture specialist.
    **security-reviewer** — Security-conscious code reviewer.
  ```

- [ ] 4.4 **Do NOT** modify `Agent` interface — `execute()` signature stays unchanged
- [ ] 4.5 **Do NOT** modify `Runtime` — no `IdentityContext` dependency, no system prompt injection
- [ ] 4.6 Write unit tests for `SimpleAgent` identity injection:
  - agent with empty stack executes with base system prompt
  - agent with identities injects identity block before system
  - formatIdentityStack renders correctly for 0, 1, 2+ entries

## Phase 5: Wiring

- [ ] 5.1 Update `src/wire/identities_wire.ts`:
  - Constructor receives `IdentityContext`
  - Instantiate `PushIdentityTool(registry, identityContext)` instead of `AssumeIdentityTool(registry)`
  - Instantiate `PopIdentityTool(identityContext)`
  - Return new tools in the `tools: Tool[]` array
- [ ] 5.2 Update `src/wire/wire.ts`:
  - Create `IdentityContext` instance
  - Pass to `IdentitiesWire`
  - Pass to `AgentsWire` (instead of Runtime)
  - Remove `AssumeIdentityTool` import
- [ ] 5.3 Update `src/wire/agents_wire.ts`:
  - Constructor receives `IdentityContext`
  - Pass `identityContext` to each `SimpleAgent` constructor
  - Replace `ToolName.ASSUME_IDENTITY` with `ToolName.PUSH_IDENTITY` + `ToolName.POP_IDENTITY` in all agent tool lists

## Phase 6: Cleanup

- [ ] 6.1 Delete `src/core/tool/assume_identity_tool.ts`
- [ ] 6.2 Verify Runtime constructor has no IdentityContext parameter
- [ ] 6.3 Update Runtime tests if needed (they should not change)

## Phase 7: Test Maintenance

- [ ] 7.1 Delete `tests/core/tool/assume_identity_tool.test.ts`
- [ ] 7.2 Update `tests/wire/identities_wire.test.ts` to cover new tools
- [ ] 7.3 Update `tests/wire/agents_wire.test.ts` to pass `IdentityContext`
- [ ] 7.4 Update any integration test that references `assume_identity` or `ASSUME_IDENTITY`
- [ ] 7.5 Run full test suite: `pnpm test`
- [ ] 7.6 Run full check suite: `pnpm check`

## File Inventory

### New files (4)

| File                                        | Purpose                                           |
| ------------------------------------------- | ------------------------------------------------- |
| `src/core/identities/identity_context.ts`   | Pushdown identity stack + `formatIdentityStack()` |
| `src/core/tool/push_identity_tool.ts`       | Push identity onto stack + return confirmation    |
| `src/core/tool/pop_identity_tool.ts`        | Pop identity from stack + return confirmation     |
| `tests/core/tool/pop_identity_tool.test.ts` | Tests for PopIdentityTool                         |

### Modified files (9)

| File                                         | Change                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| `src/core/identities/identity_types.ts`      | Add `IdentityStackEntry` if not in `identity_context.ts`                          |
| `src/core/tool/tool_types.ts`                | Replace `ASSUME_IDENTITY` with `PUSH_IDENTITY` + `POP_IDENTITY`                   |
| `src/core/agent/simple_agent.ts`             | Add `IdentityContext` constructor param, enrich system prompt internally          |
| `src/wire/wire.ts`                           | Create `IdentityContext`, pass to `IdentitiesWire` and `AgentsWire` (not Runtime) |
| `src/wire/identities_wire.ts`                | Accept `IdentityContext`, create `PushIdentityTool` + `PopIdentityTool`           |
| `src/wire/agents_wire.ts`                    | Accept `IdentityContext`, pass to agents, update tool references                  |
| `tests/core/tool/push_identity_tool.test.ts` | New file (replaces assume_identity test)                                          |
| `tests/wire/identities_wire.test.ts`         | Update for new tools                                                              |
| `tests/wire/agents_wire.test.ts`             | Pass IdentityContext to AgentsWire                                                |

### Deleted files (2)

| File                                           | Reason                                   |
| ---------------------------------------------- | ---------------------------------------- |
| `src/core/tool/assume_identity_tool.ts`        | Replaced by `push_identity_tool.ts`      |
| `tests/core/tool/assume_identity_tool.test.ts` | Replaced by `push_identity_tool.test.ts` |

### Unchanged files (compared to ADR-014 tasks)

| File                                                | Why unchanged                                               |
| --------------------------------------------------- | ----------------------------------------------------------- |
| `src/core/agent/agent_interface.ts`                 | `execute()` signature stays the same — no `extraSystem`     |
| `src/core/runtime/runtime.ts`                       | No IdentityContext dependency — Runtime is identity-unaware |
| `src/core/tool/load_identity_section_tool.ts`       | No change needed                                            |
| `src/adapters/identities/file_identity_registry.ts` | No change needed                                            |
