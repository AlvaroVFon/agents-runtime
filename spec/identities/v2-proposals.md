# Identity System v2 — Proposals

26 proposals across 6 dimensions for evolving the identity system of the
agent-runtime. Current state: 3 seed identities (`senior-debugger`,
`system-architect`, `security-reviewer`), file-based, 2 tools, ~6000 tokens.
Approved per ADR-006.

---

## Context (current system)

| Element                 | Location                                                 | Current shape                                                               |
| ----------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------- |
| IdentityManifest        | `src/core/identities/identity_types.ts:3-8`              | 4 fields: name, tagline, description, roleAffinity                          |
| IdentityRegistry        | `src/core/identities/identity_registry_interface.ts:3-8` | 4 methods: list, get, listSections, getSection                              |
| Validator               | `src/core/identities/identity_manifest_validator.ts`     | Fail-fast, aggregated errors                                                |
| FileIdentityRegistry    | `src/adapters/identities/file_identity_registry.ts`      | Reads `<root>/<name>/identity.json` + section dirs                          |
| IdentityFileSystem      | `src/adapters/identities/identity_filesystem.ts`         | fs abstraction (list dirs, read files)                                      |
| AssumeIdentityTool      | `src/core/tool/assume_identity_tool.ts`                  | Dual mode: catalog (no-arg) or profile (name)                               |
| LoadIdentitySectionTool | `src/core/tool/load_identity_section_tool.ts`            | On-demand markdown section loading                                          |
| IdentitiesWire          | `src/wire/identities_wire.ts`                            | Builds catalog sync at wire time                                            |
| AgentsWire              | `src/wire/agents_wire.ts:82`                             | Injects catalog at order:10 in EVERY agent                                  |
| EventBus                | `src/core/events/types.ts`                               | ADR-010 ownership: Runtime owns RUNTIME\_\*, AGENT\_\*, TOOL\_\*, MODEL\_\* |
| RuntimeState            | `src/core/runtime/runtime_interfaces.ts:43-57`           | No identity field; not tracked                                              |
| Identity types          | `src/core/agent/agent_types.ts`                          | 5 roles: planner, builder, explorer, general, reviewer                      |

## User-locked decisions

These were confirmed by the author during the brainstorm session:

1. **Phase A scope**: `RuntimeState.activeIdentity` + 4 EventTypes land together in one change. The `assume_identity` tool becomes a thin facade that delegates to `Runtime.assumeIdentity(name)`.
2. **Default identity UX**: When a per-agent default identity is configured (2.2), it **replaces** the catalog line for that agent. Single directive sentence. (Not appended.)
3. **Switch semantics**: When the agent switches identities mid-session, previously-loaded section content is **retained** in the context. Only the header changes. The LLM can re-load if needed.
4. **Pipeline mapping**: Stage → identity mapping is **config-driven**, not hard-coded in `PlanBuildReviewLoop`.

---

## Table of Contents

- [Dimension 1 — Structural Changes](#dimension-1--structural-changes)
- [Dimension 2 — Tool & Flow Changes](#dimension-2--tool--flow-changes)
- [Dimension 3 — New Identity Roles](#dimension-3--new-identity-roles)
- [Dimension 4 — Creation & Evolution](#dimension-4--creation--evolution)
- [Dimension 5 — System Prompt Integration](#dimension-5--system-prompt-integration)
- [Dimension 6 — Architecture & Patterns](#dimension-6--architecture--patterns)
- [Push-backs (deferred / rejected)](#push-backs-deferred--rejected)
- [Recommended Sequencing](#recommended-sequencing)

---

## Dimension 1 — Structural Changes

### 1.1 [P1] Enrich `IdentityManifest` schema

**Problem.** 4 fields are insufficient for versioning, clustering, prerequisites, and quality signals. Cannot answer: which version is loaded? What tags cluster this identity? Are there prerequisites? When should this be preferred over another with overlapping `roleAffinity`?

**Proposal.** Extend `IdentityManifest` (additive, all optional to preserve v1 JSON files):

```ts
// src/core/identities/identity_types.ts
export interface IdentityManifest {
  name: string // existing
  tagline: string // existing
  description: string // existing
  roleAffinity: IdentityRole[] // existing

  // new (all optional, defaults preserve backward compat)
  version?: SemVerString // "1.0.0"
  tags?: string[] // ["async", "concurrency", "timing"]
  whenToUse?: string // sharper than description: "task mentions 'flaky', 'race'"
  whenNotToUse?: string // explicit anti-trigger
  prerequisites?: string[] // other identity names that must be assumed first
  conflictsWith?: string[] // identity names that must NOT co-exist
  estimatedTokens?: {
    profile: number
    sections: Record<string, number>
  }
  source?: {
    repo?: string
    license?: string
    author?: string
  }
}
```

Update `IdentityManifestValidator` to accept missing fields as valid. Add test cases for back-compat (`identity.json` without new fields must still load).

**Tradeoffs.** ~10 types, ~5 validator rules. Backward compatible. Cap at ~8 fields to avoid schema drift.

**Dependencies.** None standalone. Feeds 1.2 (search/filter), 2.5 (state), 3.x (new roles with tags), 4.3 (versioning).

---

### 1.2 [P1] Add query/filter methods to `IdentityRegistry`

**Problem.** `src/core/identities/identity_registry_interface.ts:3-8` exposes only exact lookups. With 3 identities this is fine; at 15+ the system needs to filter.

**Proposal.** Add 3 methods (all optional in the interface; default impl in `FileIdentityRegistry`):

```ts
// src/core/identities/identity_registry_interface.ts
export interface IdentityRegistry {
  list(): Promise<string[]>
  get(name: string): Promise<IdentityManifest>
  listSections(name: string): Promise<string[]>
  getSection(name: string, section: string): Promise<IdentitySection>

  // new
  search(query: string): Promise<IdentityManifest[]> // matches name/tagline/description/tags
  filterByRole(role: IdentityRole): Promise<IdentityManifest[]>
  listTags(): Promise<string[]>
}
```

`search` does plain substring + tag match (no embeddings — per ADR-006).
`filterByRole` reads `roleAffinity`.
`listTags` aggregates all `manifest.tags ?? []`.

**Tradeoffs.** ~30 LOC. Pure reads. Zero new deps. 4-6 test cases per method.

**Dependencies.** 1.1 (for `tags`). Unblocks 2.2 (auto-inject), 2.3 (pipeline stages), 3.x.

---

### 1.3 [P2] Stable identity index in `FileIdentityRegistry`

**Problem.** `src/adapters/identities/file_identity_registry.ts:28-37` re-reads the directory on every `list()`. At 50 identities and 200 steps, that's 200 syscalls per session.

**Proposal.** Add a private `Map<string, IdentityManifest>` cache invalidated on first read per process. Expose a `refresh()` method for the wire to call after seeding new identities. Keep public interface unchanged.

**Tradeoffs.** ~15 LOC. Saves I/O. Adds state — needs a test that mutates a file and calls `refresh()`.

**Dependencies.** None. Only beneficial above ~20 identities.

---

### 1.4 [P0 — REJECT] Move to DB-backed registry

**Problem (theoretical).** File-based is static. Cannot scale to thousands or be remotely shared.

**Push-back.** Current system has 3 identities and ~6000 tokens. ADR-006 deferred until 50+. The hex architecture already supports swapping the adapter. A future `SqlIdentityRegistry implements IdentityRegistry` is a one-file change with zero call-site impact. Premature optimisation.

**Proposal.** Do not change. Re-evaluate if the seed inventory crosses 30 entries or a managed/remote scenario emerges (Phase ≥ 22+).

**Tradeoffs.** Zero cost. Risk: if this becomes urgent, the schema (1.1) should already be in place.

---

## Dimension 2 — Tool & Flow Changes

### 2.1 [P1] Identity switching via existing tool

**Problem.** ADR-006 locks to "one identity per session" (line 88-90). A reviewer that finds a security bug cannot drop `code-reviewer` and assume `security-reviewer`.

**Proposal.** Two changes to `AssumeIdentityTool`:

1. **No new tool.** `assume_identity({ name: 'X' })` while one is already active becomes an explicit **switch** (not an error, not silent). The tool's output gets a one-line header: `"Switched from <previous> to <new>"`. The agent must acknowledge it lost prior section state, but the sections themselves remain in context (**retained** — per user-locked decision).
2. **Drop variant.** When the agent calls `assume_identity({})` after an identity is active, it drops the identity rather than listing the catalog. Catalog listing is preserved for the first call in a session.

**Tradeoffs.** ~15 LOC in `AssumeIdentityTool`. One new EventType (`IDENTITY_DROPPED`, prop 6.2). Backward compatible: first-call behavior unchanged.

**Dependencies.** 2.5 (active identity in `RuntimeState`) — without state, the tool has no way to know "already active".

---

### 2.2 [P1] Auto-inject identity per `roleAffinity` at agent start

**Problem.** The agent must call `assume_identity` manually. For deterministic agents (PLANNER, REVIEWER) that always benefit from one specific identity, this wastes 1 iteration per session to call a tool whose outcome is predictable.

**Proposal.** Per-agent default identity driven by configuration:

```json
{
  "identities": {
    "defaults": {
      "planner": "system-architect",
      "reviewer": "security-reviewer"
    }
  }
}
```

When set, the catalog line for `<name>` is **removed** from `identityCatalog` (replaced, not appended — per user-locked decision) and a single line is injected: `"You operate under the <name> identity. To switch, call assume_identity with another name."`

When no default is configured, the existing behavior (full catalog listing) is preserved. Opt-in via config.

**Tradeoffs.** ~20 LOC in wire + 1 new config key. Saves tokens and iterations. Reduces agent autonomy — mitigated by making this opt-in (config-driven, not always-on).

**Dependencies.** 2.5 (state tracks active identity), 6.3 (event for observability).

---

### 2.3 [P1] Pipeline integration: identity per workflow stage

**Problem.** `src/core/loop/plan_build_review_loop.ts:26-82` runs planner→builder→reviewer with a single static system prompt and no identity awareness. A planning stage benefits from `system-architect`; a build stage hitting a bug benefits from `senior-debugger`; review benefits from `security-reviewer`.

**Proposal.** Stage → identity mapping in **config** (per user-locked decision, not hard-coded):

```json
{
  "identities": {
    "pipeline": {
      "plan": "system-architect",
      "review": "security-reviewer"
    }
  }
}
```

When the loop calls `Runtime.start()` / `switchAgent()` for a stage with a mapped identity, it injects a stage-conditional task hint: `"You are operating as <identity>. Use load_identity_section when needed."` The agent can still switch via `assume_identity` (2.1).

The loop emits a new `IDENTITY_AUTO_INJECTED` event (6.2) so the JSONL shows the auto-suggestion. The agent's own `assume_identity` calls remain observable independently.

**Tradeoffs.** ~30 LOC. Couples the loop to identity names — mitigated by config-driven approach. If a mapped identity is not in the registry, fall back to current behavior (log warning, no injection).

**Dependencies.** 2.5, 6.2, 6.3.

---

### 2.4 [P2 — DEFER] Compose multiple identities simultaneously

**Problem.** A task that is "design a database schema (architect) with proper indices (database-engineer) and consider security (security-reviewer)" needs more than one identity concurrently.

**Push-back.** Three reasons to defer:

- **Conflict resolution is undefined.** `senior-debugger` says "isolate one variable"; `system-architect` says "explore the design space". Defining a precedence / union algebra is a research problem.
- **Context cost compounds.** Loading 2 profiles + 2 sections = 2x tokens for the same prompt.
- **The real ask is usually a 4th identity** that combines them (e.g., `database-performance-engineer` that absorbs both `database-engineer` and a perf angle). This is **composition-by-authoring**, not composition-by-runtime, and is strictly cheaper.

**Proposal.** Defer runtime composition. Instead, support **authoring-time composition** via the `prerequisites` field (1.1) and an identity-authoring skill workflow: "when you find yourself combining X+Y in a session, author a Z that absorbs the overlap." Keep runtime strict: one identity at a time.

**Tradeoffs.** Zero implementation cost. Higher cognitive cost for identity authors — but the `identity-authoring` skill (`.opencode/skills/identity-authoring/SKILL.md`) is the right place for that.

**Dependencies.** 1.1 (`prerequisites`).

---

### 2.5 [P0] Track active identity in `RuntimeState`

**Problem.** None of the above proposals are implementable without the runtime knowing which identity (if any) is active. The agent's `assume_identity` call is currently invisible — just a generic `TOOL_COMPLETE` event in the JSONL.

**Proposal. This is the foundation.** Add two fields to `RuntimeState` (`src/core/runtime/runtime_interfaces.ts:43-57`):

```ts
export interface RuntimeState {
  // ...existing fields (status, agentName, task, modelId, currentIteration, ...)
  activeIdentity: string | null
  identityHistory: Array<{
    name: string
    assumedAt: number
    source: 'tool' | 'auto-inject' | 'pipeline'
  }>
}
```

Expose two new methods on `Runtime`:

```ts
assumeIdentity(name: string, source: IdentitySource): void
dropIdentity(source: IdentitySource): void
```

Both methods emit identity events (6.2) before mutating state. The `AssumeIdentityTool.execute()` delegates to `Runtime.assumeIdentity(name, 'tool')` instead of emitting its own event or returning markdown directly. The tool becomes a thin RPC facade.

**Critical (per ADR-010):** The `Runtime` is the **owner** of identity events. The tool does **not** emit them. This is non-negotiable — the event ownership matrix requires it.

**Tradeoffs.** ~40 LOC in Runtime, ~20 in tool, ~5 in interface. Foundation for 2.1, 2.2, 2.3, 6.2, 6.3, 6.4. Must land first.

**Dependencies.** None.

---

### 2.6 [P2] Add identity to `EventMetadata`

**Problem.** The agent's active identity is a property of "what context was the model called with," not of "what tool ran." Placing it in `EventMetadata` makes every event on the timeline implicitly carry the identity — no payload bloat, no per-event join.

**Proposal.** Add `activeIdentity?: string` to `EventMetadata` (`src/core/events/types.ts:36-43`):

```ts
export interface EventMetadata {
  traceId: string
  spanId: string
  parentSpanId?: string
  timestamp: string
  sequence: number
  sessionId?: string
  activeIdentity?: string // new
}
```

The Runtime injects `currentState.activeIdentity` into the metadata of every event it emits. Consumers that want "show me all events while the agent was X" filter on `metadata.activeIdentity`, not on a per-event payload field.

**Tradeoffs.** Cleaner than per-event payload. One field × every event × every session. Negligible token/bloat cost.

**Dependencies.** 2.5.

---

## Dimension 3 — New Identity Roles

### 3.1 [P2] Domain experts

Each with `roleAffinity: ['builder']` and triggered when the agent encounters relevant imports or symbols. ~3-4 patterns + 1-2 anti-patterns + 1 example per identity.

- **`react-dev`** — hooks lifecycle, effect deps, re-render traps, controlled vs. uncontrolled, key semantics
- **`python-dev`** — GIL, asyncio vs threading, dataclasses vs pydantic, packaging, import traps
- **`go-dev`** — error wrapping, goroutine leaks, interface satisfaction, generics (1.22+), context passing
- **`database-engineer`** — query plans, isolation levels, index selection, N+1 detection, migration strategies

**Dependencies.** 1.1 (versioning), 1.2 (filtering by tag).

---

### 3.2 [P2] Process identities

- **`tdd-practitioner`** — red-green-refactor, test pyramid, characterisation tests, when to skip tests
- **`code-reviewer`** — review checklists, calibrated severity (blocking vs. nit), diff reading strategy. Note: overlaps with `security-reviewer`; keep scope narrow to code correctness, not security.
- **`documentation-writer`** — audience analysis, scannability, examples > explanations, "what would a new hire ask"

---

### 3.3 [P3 — DEFER] `identity-selector` meta-identity

A reasoning pattern for "which identity fits this task." The existing catalog + `roleAffinity` already encodes this. Defer unless auto-injection (2.2) shows a quality gap: that agents are consistently choosing the wrong identity even with the right catalog.

---

### 3.4 [P2] Project-specific identities

An identity that **absorbs the project's conventions from `AGENTS.md`** as principles. Generated at wire time, cached, refreshed on `AGENTS.md` change.

Implementation: a `RepoConventionsIdentity` adapter that implements `IdentityRegistry` and is composed on top of `FileIdentityRegistry` via a `CompositeIdentityRegistry` (chain of registries, first match wins). Use case: monorepos where each subproject has its own conventions.

Identity name: `repo-conventions`. `roleAffinity: ['builder', 'reviewer']`.

**Risk.** Conflation with project rules. The system prompt is supposed to _enhance_, not _replace_, `AGENTS.md`. Keep as principles only, never as enforcement.

---

### 3.5 [P3 — REJECT] Anti-identities (lazy-programmer, over-engineering)

**Push-back.** Every existing identity already has an `anti-patterns/` section. Encoding anti-patterns as their own identity inverts the model: instead of "do X well, avoid Y" you get "don't do Y" as the entire reasoning strategy. The reasoning is positive (heuristics, frameworks) even when the patterns are negative.

If the concern is "make sure bad patterns surface," strengthen the anti-platitude checks in the seed test (`tests/integration/seed_identities.test.ts`) and in the `identity-authoring` skill (`.opencode/skills/identity-authoring/SKILL.md:79-100`).

---

### 3.6 [P2] `commit-author` identity

Drafts conventional-commit messages. `roleAffinity: ['builder']`. Triggers on `git status` / `git diff` output. Very narrow scope, high frequency every session — exceptionally high leverage.

---

### 3.7 [P2] `flaky-test-hunter` identity

Specific to CI flakes. Stricter scope than `senior-debugger`. `roleAffinity: ['builder']`. Tagged: `flaky`, `ci`, `timing`. Helps when the agent sees a CI failure log.

---

## Dimension 4 — Creation & Evolution

### 4.1 [P3 — DEFER] Runtime identity creation

**Push-back.** The bottleneck in authoring is **markdown content quality**, not file creation. A runtime-generated identity would inherit whatever the LLM's training data says — which is the average of GitHub, exactly the platitudes the seed test blocks. The value of `senior-debugger` is that a human wrote 80 lines of worked example, not that a file exists.

If a future use case emerges (e.g., "learn a framework's idioms by reading 5 source files"), revisit as a `distill-identity` tool that produces a PR with the human in the loop.

---

### 4.2 [P1] Identity quality metrics

**Problem.** Identity quality is "the make-or-break factor" (per `identity-authoring` skill and ADR-006 §"Pattern quality"), but the runtime produces zero signal about which identities are used, which correlate with success, and which waste tokens.

**Proposal.** Add identity usage metrics via the existing `Metrics` port (`src/core/metrics/metrics_interface.ts`):

```ts
// Counters
identity.assumed             labels: { name, source }
identity.dropped             labels: { name, reason }
identity.section_loaded      labels: { name, section }
identity.tool_iterations     labels: { name }

// Histograms
identity.profile_tokens     // size of the profile markdown returned
identity.section_tokens
```

A `MetricsCollectorSubscriber` already exists (`docs/adapters/metrics_collector.subscriber.md`). Add a small `IdentityMetricsSubscriber` (or extend the existing one) that listens to the new identity events (6.2) and increments counters. No new port needed.

**Tradeoffs.** ~50 LOC. Pure observability — does not change behavior. Quality signal emerges over many sessions.

**Dependencies.** 2.5, 6.2.

---

### 4.3 [P2] Identity versioning

**Problem.** If a senior engineer improves `senior-debugger`'s race-condition walkthrough, existing sessions that loaded the old version silently differ from new ones. In a long-running deployment, identity drift is invisible.

**Proposal.** Add `version?: SemVerString` to `IdentityManifest` (1.1). The validator checks `^\d+\.\d+\.\d+$` when present. A new `listVersions(name)` method returns `string[]` for a future "what changed?" view. Identity event payloads (6.2) carry `version`.

**Convention (not enforced by code):** Authors bump the minor version on in-place edits. Creating a new identity (new directory) is preferred over in-place edits for significant changes, because old sessions must replay bit-for-bit.

**Tradeoffs.** ~10 LOC. Convention-only — power comes from discipline, not code.

**Dependencies.** 1.1, 6.2.

---

### 4.4 [P3 — DEFER] Learn from identity usage

**Push-back.** "Learning" implies a feedback loop that updates identities. Same objection as 4.1: the bottleneck is human-written quality, not aggregated signal. Runtime write access to `identities/` is also a security boundary (that directory is the human's curated content).

**Proposal.** Defer. The metrics from 4.2 give the human a dashboard; humans edit identities. If a future "suggest improvements to identity X" feature emerges, implement it as a read-only analysis tool, not a self-writing identity system.

---

## Dimension 5 — System Prompt Integration

The current cost in `agents_wire.ts:82`: every agent's system prompt unconditionally contains the catalog string built in `identities_wire.ts:33-69`. With 3 identities, that's ~150 tokens × 5 agents × every step. Wasted: the agent still has to call `assume_identity` to act on it, and once it assumes, the catalog is even less relevant.

### 5.1 [P1 — RECOMMENDED] Per-role catalog filtering

**Problem.** The catalog is paid by every agent at every step. Agents whose `roleAffinity` excludes a given identity never benefit from seeing it in the catalog.

**Proposal.** Two changes in `IdentitiesWire`:

1. **Per-agent filtering.** The catalog builder receives the agent's `roleAffinity` and lists only identities whose `roleAffinity` includes the agent's role. PLANNER sees only planner-affinity identities; BUILDER sees builder-affinity identities.
2. **Skip entirely when default is set** (combines with 2.2). When `identities.defaults[agentName]` is set, the catalog for that agent is replaced with the single directive line from 2.2.

In `agents_wire.ts:82`, the wire continues to pass `identityCatalog` per agent — the filtering happens inside `IdentitiesWire`. Net change: 1 method signature widening + ~15 LOC.

**Tradeoffs.** Saves ~50-100 tokens per agent per step. Zero new failure modes. Backward compatible (with no defaults configured, behavior is unchanged — but tighter).

**Dependencies.** Combines with 2.2.

---

### 5.2 [P2 — DEFER] Budget-aware catalog injection

**Proposal.** `SystemPromptBuilder.build()` becomes aware of a `maxTokens` budget. It drops sections starting from highest `order` downward if the joined prompt exceeds the budget. Identity catalog (order 10) would be the first to go.

**Push-back.** Conflates identity discovery with prompt budget. The existing `ContextManager` (sliding window) handles the long-history budget. The system prompt is small. YAGNI. Defer.

---

### 5.3 [P2 — DEFER] Replace catalog with "discover via tool" flag

**Proposal.** Remove the catalog from the system prompt entirely. Add a line: "Identities are available via `assume_identity`." The agent calls `assume_identity({})` to discover what exists, costing 1 extra iteration when it does so.

**Push-back.** At 3 identities, this is a net loss: saves ~150 prompt tokens but costs 1 iteration × ~200 output tokens = wash. Worse, the agent might never discover identities because nothing prompts it. At 50+ identities, this becomes the clear default. Defer until >10 identities.

---

## Dimension 6 — Architecture & Patterns

### 6.1 [P0] Identity becomes a first-class concept in Runtime

**Problem.** Identity is just a tool today. The Runtime does not know about it, cannot emit lifecycle events, cannot make identity-aware decisions.

**Proposal.** Treat identity like `Agent`: a first-class concept with state, lifecycle methods, and events. Implement via prop 2.5 (state fields) + prop 6.2 (events) + Runtime methods. The `assume_identity` tool becomes a thin facade.

**Tradeoffs.** ~60 LOC across Runtime, tool, and events. Foundational.

**Dependencies.** 2.5 (must land first).

---

### 6.2 [P1] EventBus events for identity lifecycle

**Problem.** `assume_identity` emits a generic `TOOL_COMPLETE` event. To trace "the agent's behavior under X identity", consumers must join tool-call events with tool arguments. Brittle and O(n²) when replaying sessions.

**Proposal.** Four new events, owned by **Runtime** (per ADR-010 ownership matrix — Runtime owns identity events, Tools do not):

| Event                     | Owner   | Payload                                                                                       |
| ------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| `IDENTITY_ASSUMED`        | Runtime | `{ name, version?, source: 'tool' \| 'auto-inject' \| 'pipeline', previous: string \| null }` |
| `IDENTITY_DROPPED`        | Runtime | `{ name, reason: 'switch' \| 'explicit' \| 'session_end' }`                                   |
| `IDENTITY_AUTO_INJECTED`  | Runtime | `{ name, trigger: 'roleAffinity' \| 'pipeline-stage' }`                                       |
| `IDENTITY_SECTION_LOADED` | Runtime | `{ identity, section, fileCount, tokensApprox }`                                              |

Add to `EventType` enum and `EventPayloads` map in `src/core/events/types.ts:1-87`. Wire emission in the new `Runtime.assumeIdentity()` / `dropIdentity()` methods (2.5) and inside `LoadIdentitySectionTool` via Runtime delegation. Update `event_ownership.test.ts` matrix.

**Tradeoffs.** 4 enum entries, 4 payload types, 4 emit sites. None of these touch hot paths.

**Dependencies.** 2.5 (must land together).

---

### 6.3 [P1] Tracer and Metrics track identity usage

Covered by prop 4.2 (metrics) plus an optional Tracer span: open `identity.<name>` on `IDENTITY_ASSUMED`, close on `IDENTITY_DROPPED`. Spans get logged in the JSONL alongside the existing tracing output. ~25 LOC.

**Dependencies.** 2.5, 6.2.

---

### 6.4 [P2] Identity-aware context trimming

**Problem.** `src/core/context/sliding_window_context_manager.ts` trims by recency alone. If the agent is under `senior-debugger`, trimming the `principles/` section it just loaded (at cost of an iteration) is wasteful.

**Proposal.** Two options:

- **Cheap (recommended):** Tag tool-result messages with the active identity at the time they were generated (in `Message` metadata). When trimming, prefer to drop messages from identities the agent is **no longer under** over dropping recent work from the current identity. Implementation: 1 metadata field + 1 sort comparator in `SlidingWindowContextManager`. ~30 LOC.
- **Expensive (defer):** Identity gets a token budget allocation (e.g., "senior-debugger profile reserves 800 tokens"). Couples context trimming to identity schema. Real refactor.

**Tradeoffs.** Cheap option respects identity context without changing the architecture. Expensive option is a real refactor — defer.

**Dependencies.** 2.5.

---

### 6.5 [P2] Document identity as a runtime primitive

**Proposal.** Add `docs/core/identity.md` describing the runtime's view of identity: `RuntimeState.activeIdentity`, the lifecycle methods, the events emitted, and how identity relates to (but does not replace) the `AgentName` role. Update ADR-006 with a "Runtime integration" addendum documenting the implementation. The ADR becomes the canonical reference; the doc mirrors it.

**Dependencies.** After 2.5 and 6.2 land.

---

## Push-backs (deferred / rejected)

For quick reference, proposals explicitly deferred or rejected during the brainstorm:

| #   | Proposal                    | Verdict              | Why                                                    |
| --- | --------------------------- | -------------------- | ------------------------------------------------------ |
| 1.4 | DB-backed registry          | Defer >30 identities | File-based is sufficient; hex arch supports swap       |
| 2.4 | Runtime composition         | Defer indefinitely   | Author composites; runtime algebra is undefined        |
| 3.3 | `identity-selector` meta    | Defer                | Existing catalog + roleAffinity already encodes this   |
| 3.5 | Anti-identities             | Reject               | Duplicates existing `anti-patterns/` sections          |
| 4.1 | Runtime identity creation   | Defer                | Quality bottleneck is human content, not file creation |
| 4.4 | Learning from usage         | Defer                | Observability (4.2) is the right floor                 |
| 5.2 | Budget-aware prompt         | Defer                | YAGNI for small system prompt                          |
| 5.3 | "Discover via tool" catalog | Defer >10 identities | Net token cost neutral or negative now                 |

---

## Recommended Sequencing

```
Phase A (foundation, 1 session)
  2.5  Track active identity in RuntimeState         [P0]
  6.2  EventBus events for identity lifecycle        [P1]
  4.2  Identity quality metrics                      [P1]
  6.3  Tracer + Metrics for identity                 [P1]
  6.5  ADR-006 update + docs/core/identity.md        [P2]

Phase B (catalog efficiency, 1 session)
  1.1  Enrich IdentityManifest schema                [P1]
  1.2  Add search/filter to registry                 [P1]
  5.1  Per-role catalog filtering                    [P1]

Phase C (auto-injection, 1 session)
  2.2  Per-agent default identity (config-driven, REPLACE)   [P1]
  2.3  Pipeline stage identity mapping (config-driven)       [P1]
  2.1  Identity switching (RETAIN sections)                  [P1]

Phase D (context-aware, 1 session)
  6.4  Identity-aware context trimming (cheap)       [P2]
  2.6  Identity in EventMetadata                      [P2]

Phase E (content growth, ongoing)
  3.1  Domain expert identities                      [P2]
  3.2  Process identities                            [P2]
  3.4  Repo-conventions identity                     [P2]
  3.6  commit-author identity                        [P2]
  3.7  flaky-test-hunter identity                    [P2]
  4.3  Versioning convention                         [P2]
```

**Test estimate:** ~25-30 across all phases: state field changes, event emission + ownership matrix, registry methods, config-driven defaults, switch semantics, metrics counters, integration with `PlanBuildReviewLoop`. Existing 614 tests must remain green.
