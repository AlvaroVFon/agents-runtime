# Tasks: Identity Stack — Pushdown Identities with Dynamic System Prompt Injection

## Review Workload Forecast

| Field                   | Value                            |
| ----------------------- | -------------------------------- |
| Estimated changed lines | ~500-600 (additions + deletions) |
| 400-line budget risk    | Medium                           |
| Chained PRs recommended | No                               |
| Suggested split         | Single PR                        |
| Delivery strategy       | single-pr                        |

Decision needed before apply: No
Chained PRs recommended: No
Chain strategy: single-pr
400-line budget risk: Medium

## Phase 1: Identity Stack Core Module

- [ ] 1.1 Create `src/core/identities/identity_context.ts` with `IdentityStackEntry` interface and `IdentityContext` class (push, pop, current, all, isEmpty)
- [ ] 1.2 Add `IdentityStackEntry` type to `identity_types.ts` (or keep in identity_context.ts)
- [ ] 1.3 Write unit tests in `tests/core/identities/identity_context.test.ts`:
  - push adds entry, current returns top, all returns full stack
  - pop removes and returns top, pop on empty returns undefined
  - isEmpty returns correct state
  - all is read-only (defensive copy or ImmutableArray)

## Phase 2: PushIdentityTool

- [ ] 2.1 Create `src/core/tool/push_identity_tool.ts`:
  - Constructor receives `IdentityRegistry` + `IdentityContext`
  - No args (`{}`) → lists catalog (like current `assume_identity`)
  - `{name: "X"}` → fetches manifest via registry, pushes IdentityStackEntry to IdentityContext, returns confirmation + tagline + available sections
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

## Phase 4: Dynamic System Prompt Injection

- [ ] 4.1 Modify `SimpleAgent.execute()` in `src/core/agent/simple_agent.ts`:
  - Add optional `extraSystem?: string` parameter
  - When provided, compose `system + "\n\n" + extraSystem`
  - When not provided, behavior unchanged
- [ ] 4.2 Modify `Agent` interface in `src/core/agent/agent_interface.ts` (if needed) to reflect new signature
- [ ] 4.3 Modify `Runtime.executeAgent()` in `src/core/runtime/runtime.ts`:
  - Inject `IdentityContext` via constructor
  - Build identity block from `identityContext.all` when stack is non-empty
  - Pass identity block as `extraSystem` to `agent.execute()`
  - When stack is empty, pass nothing (no identity block)
- [ ] 4.4 Write unit tests for identity block formatting (can be part of runtime tests or separate)

## Phase 5: Wiring

- [ ] 5.1 Update `src/wire/identities_wire.ts`:
  - Constructor receives `IdentityContext`
  - Instantiate `PushIdentityTool(registry, identityContext)` instead of `AssumeIdentityTool(registry)`
  - Instantiate `PopIdentityTool(identityContext)`
  - Return new tools in the `tools: Tool[]` array
- [ ] 5.2 Update `src/wire/wire.ts`:
  - Create `IdentityContext` instance
  - Pass to `IdentitiesWire`
  - Pass to `Runtime` constructor
- [ ] 5.3 Update `src/wire/agents_wire.ts`:
  - Replace `ToolName.ASSUME_IDENTITY` with `ToolName.PUSH_IDENTITY` + `ToolName.POP_IDENTITY` in all agent tool lists
- [ ] 5.4 Update `src/wire/tools_wire.ts` (if any changes needed for identity tool registration)

## Phase 6: Cleanup

- [ ] 6.1 Delete `src/core/tool/assume_identity_tool.ts`
- [ ] 6.2 Update `Runtime` constructor signature and internal references if needed
- [ ] 6.3 Update `Runtime` tests to reflect new constructor parameter

## Phase 7: Test Maintenance

- [ ] 7.1 Delete `tests/core/tool/assume_identity_tool.test.ts`
- [ ] 7.2 Update `tests/wire/identities_wire.test.ts` to cover new tools
- [ ] 7.3 Update any integration test that references `assume_identity` or `ASSUME_IDENTITY`
- [ ] 7.4 Run full test suite: `pnpm test`
- [ ] 7.5 Run full check suite: `pnpm check` (lint, format, typecheck, tests)

## File Inventory

### New files (4)

| File                                        | Purpose                                        |
| ------------------------------------------- | ---------------------------------------------- |
| `src/core/identities/identity_context.ts`   | Pushdown identity stack with entry type        |
| `src/core/tool/push_identity_tool.ts`       | Push identity onto stack + return confirmation |
| `src/core/tool/pop_identity_tool.ts`        | Pop identity from stack + return confirmation  |
| `tests/core/tool/pop_identity_tool.test.ts` | Tests for PopIdentityTool                      |

### Modified files (10)

| File                                         | Change                                                        |
| -------------------------------------------- | ------------------------------------------------------------- |
| `src/core/identities/identity_types.ts`      | Add IdentityStackEntry if not in identity_context.ts          |
| `src/core/tool/tool_types.ts`                | Replace ASSUME_IDENTITY with PUSH_IDENTITY + POP_IDENTITY     |
| `src/core/agent/simple_agent.ts`             | Add extraSystem param to execute()                            |
| `src/core/agent/agent_interface.ts`          | Update execute signature if needed                            |
| `src/core/runtime/runtime.ts`                | Add IdentityContext, inject identity block into system prompt |
| `src/wire/wire.ts`                           | Create IdentityContext, pass to IdentitiesWire and Runtime    |
| `src/wire/identities_wire.ts`                | Accept IdentityContext, create new tools                      |
| `src/wire/agents_wire.ts`                    | Update tool references                                        |
| `tests/core/tool/push_identity_tool.test.ts` | New file (replaces assume_identity test)                      |
| `tests/wire/identities_wire.test.ts`         | Update for new tools                                          |

### Deleted files (2)

| File                                           | Reason                                 |
| ---------------------------------------------- | -------------------------------------- |
| `src/core/tool/assume_identity_tool.ts`        | Replaced by push_identity_tool.ts      |
| `tests/core/tool/assume_identity_tool.test.ts` | Replaced by push_identity_tool.test.ts |
