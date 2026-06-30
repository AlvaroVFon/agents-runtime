# Change Examples

Worked examples for each type of ROADMAP/CHANGELOG change.

## Example 1: Phase completed

Phase 14 (Agentic loop pipeline) finished.

### ROADMAP.md changes

In the Phases table, change the state column:

```diff
 | 14  | Agentic loop pipeline              | ~2       | 13           | ⬜    |
+                                                                              ✅    |
```

In the History section, add a row:

```diff
 | Task                                  | Phase |
 | ------------------------------------- | ----- |
+| Agentic loop pipeline                 | 14    |
 | Output Strategy Pattern               | 13    |
```

In the Next section, remove the completed item:

```diff
 | Priority | Task                                | Detail |
 | -------- | ----------------------------------- | ------ |
-| 1        | **Phase 14: Agentic loop pipeline** | ...    |
+| 1        | **Phase 15: Observability**         | ...    |
```

### CHANGELOG.md changes

Add a new section at the top:

```markdown
## Phase 14 — Agentic loop pipeline (~2 sessions)

- PlanBuildReviewLoop as Loop implementation
- Runtime.switchAgent(agentName, task) implemented
- Runtime.getParsedOutput() exposed
- Agent name in AGENT_STEP and RUNTIME_START event payloads
- Pipeline enabled by default in CLI
- Files: src/core/runtime/runtime.ts, src/wire/agents.wire.ts
```

## Example 2: New phase added

Phase 19 (Multi-agent orchestration) proposed.

### ROADMAP.md changes

Append a row to the Phases table:

```diff
 | 18  | Session management                 | ~2       | 8, 12        | ⬜    |
+| 19  | Multi-agent orchestration          | ~2-3     | 14, 18       | ⬜    |
```

If the phase needs explanation, add a bullet to Investigations section instead — the Phases table should stay terse.

## Example 3: New component shipped

A new `ResultCache` component was added in Phase 17.

### ROADMAP.md changes

Append a row to the Components table:

```diff
| PatternLibrary      | Library of reasoning profiles (Identities). See ADR-006 |
+| ResultCache         | Cache of read-only tools. Invalidation on writes. See ADR-003 |
```

Do NOT add a `Phase` column. The phase is in the Phases table.

## Example 4: New ADR created

ADR-008: Concurrent Agent Execution — Fan-out Pattern.

### ROADMAP.md changes

Add a bullet to the ADRs section:

```diff
- ADR-007: Output Strategy — Polymorphic Validation via Strategy (Accepted)
+- ADR-008: Concurrent Agent Execution — Fan-out Pattern (Proposed)
```

### CHANGELOG.md changes

No CHANGELOG change. ADR detail lives in `docs/adrs/008-*.md`.

## Example 5: Learning discovered

Runtime.cancel() does not propagate to in-flight provider requests.

### ROADMAP.md changes

Add a bullet to the Learnings section:

```diff
- 002: Context trimming breaks tool/assistant message pair integrity
+- 003: Runtime.cancel() does not propagate to in-flight provider requests
```

### CHANGELOG.md changes

No CHANGELOG change. Learning detail lives in `docs/learnings/003-*.md`.

## Example 6: Priority changed

Phase 15 is more urgent than Phase 17.

### ROADMAP.md changes

Reorder the Next section. The Phases table order does not need to change.

## Example 7: Investigation resolved

ContextManager strategy decided: keep sliding window for now, revisit in 6 months.

### ROADMAP.md changes

Remove the bullet from Investigations. If notable, add to CHANGELOG.

## Anti-example: What NOT to do

Bad: adding a "Phase 14 detail" section back to ROADMAP.

```diff
+## Phase 14 — Agentic loop pipeline
+
+PlanBuildReviewLoop is a Loop implementation that orchestrates...
+
+**Files touched:**
+- src/core/runtime/runtime.ts
+- src/wire/agents.wire.ts
```

This content belongs in CHANGELOG.md. ROADMAP only flips the state emoji.
