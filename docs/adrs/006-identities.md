# ADR-006: Identities — Swappable Reasoning Profiles

## Status

Accepted

## Context

The agent runtime ships with 5 hardcoded agent roles (`AgentName`: planner, builder, explorer, general, reviewer). Each role has a static system prompt that never changes. A `builder` agent designing a REST API uses the same system prompt as a `builder` agent debugging a race condition.

Expert reasoning is domain-specific. An expert debugger does not just "know more facts" — they think _differently_ about the problem: they form hypotheses, design experiments, isolate variables. An expert architect thinks in tradeoffs and non-functional requirements. The reasoning strategy should adapt to the problem, but the current identity system is static.

### What this is — and what it is NOT

An **identity** is a swappable reasoning profile the agent can _assume_ for the rest of a session. It provides a coherent set of frameworks, anti-patterns, and worked examples that the agent uses to reason within its structural role.

| Concept             | What it encodes             | Example                                                   |
| ------------------- | --------------------------- | --------------------------------------------------------- |
| **Identity** (this) | HOW to reason within a role | "Hypothesis-driven debugging specialist" for the builder  |
| Knowledge / RAG     | WHAT to know about a domain | "useEffect runs after render"                             |
| Prompt template     | WHAT to say in a response   | "Write a function that {{task}}"                          |
| Project rules       | WHAT constraints apply      | "Use pnpm, tests in node:test, files follow name.role.ts" |
| System prompt       | WHO the agent is            | "You are a builder agent"                                 |

The distinction is **reasoning vs knowledge**. RAG gives the agent more facts. An identity gives the agent better _thinking strategies_ within its assigned role. A senior engineer's advantage is not factual knowledge — it is the reasoning frameworks they have internalized.

### Why this matters

The identity does **not replace the role** (the `AgentName`). It enhances it. A `builder` agent can assume `senior-debugger` to debug well, or `system-architect` to design well. The role is the structural who; the identity is the reasoning what.

This is the differentiator of the project. Most agent frameworks treat the system prompt as a static string. Some use prompt templates or project rules. None that we have seen treat _reasoning strategies_ as a first-class, consultable resource that the agent pulls on-demand within its role.

## Decision

Implement identities as **two coordinated tools** backed by a file-based library. The agent assumes an identity at the start of a session and dives into specific sections on-demand.

### Architecture

```
identities/
  <name>/
    identity.json              ← profile (always loaded)
    principles/                ← reasoning frameworks, on-demand
    anti-patterns/             ← what to avoid, on-demand
    examples/                  ← worked walkthroughs, on-demand
    references/                ← bibliography, on-demand (optional)
```

The identity is a **directory**, not a file. The `identity.json` is small (~200 words). The depth lives in subdirectories loaded only when the agent needs them. This is context-window friendly: agents only pay the token cost of what they actually consult.

### Core interfaces

```ts
// src/core/identities/identity.types.ts
export interface IdentityManifest {
  name: string
  tagline: string
  description: string
  roleAffinity: IdentityRole[] // 'planner' | 'builder' | 'explorer' | 'general' | 'reviewer'
}

export interface IdentitySection {
  name: string
  files: IdentitySectionFile[] // markdown content, sorted by filename
}

// src/core/identities/identity_registry.interface.ts
export interface IdentityRegistry {
  list(): Promise<string[]>
  get(name: string): Promise<IdentityManifest>
  listSections(name: string): Promise<string[]>
  getSection(name: string, section: string): Promise<IdentitySection>
}
```

Zero external dependencies. `FileIdentityRegistry` (the only adapter) reads from a configurable root directory and validates the JSON schema at load time.

### Tools

Two separate tools, not one. Each has a clear, distinct intent:

- **`assume_identity`** — load a profile. Called once at the start of a session when the task matches the identity's `roleAffinity`. Returns the manifest + catalog of available sections. Calling with no args lists all available identities.
- **`load_identity_section`** — load a section (e.g. `principles`, `anti-patterns`, `examples`). Returns the concatenated markdown content of that section. Called when the agent needs to dive deeper.

Why two tools: the LLM has clearer intent. "Assume" = take on a role. "Load section" = read resources of my current role. One tool with two modes would be a Swiss-army knife; two tools are surgical.

### Scope per session

**One identity per session**, the first one assumed. The agent operates under that identity for the duration. Switching mid-session is not supported in v1 — it would require runtime state tracking and is not justified by current use cases.

### Identity content

The library is markdown-heavy but the structure is JSON-typed. Every identity has a validated `identity.json` profile and optional subdirectories of `.md` files. The `FileIdentityRegistry` discovers subdirectories automatically — there is no schema for section names. Contributors can add any section type without code changes.

**Pattern quality is the make-or-break factor.** A library of platitudes ("be thorough", "consider edge cases") is worse than no library — it wastes an iteration and adds noise. Every pattern must pass the test: _"Would a senior engineer find this framework actionable, or is it obvious?"_ If obvious, it does not belong. The seed content ships with this discipline enforced: a 3-line anti-platitude check runs as part of the seed integration test.

### DI flow

```
IdentitiesWire
  ├── new FileIdentityRegistry(config.get('identitiesDir'))
  ├── new AssumeIdentityTool(registry)
  └── new LoadIdentitySectionTool(registry)
       ↓
ToolsWire.register(identityTools)
       ↓
Wire.bootstrap() — IdentitiesWire runs before ToolsWire
```

Identities are configured via `Config.identitiesDir` (env: `IDENTITIES_DIR`, default: `identities`).

## Consequences

### Positive

- Agent reasoning becomes **adaptive** — the strategy matches the problem, not a fixed string
- Zero changes to Runtime, Agent, or Loop — the tool contract absorbs the complexity
- Library is **extensible by humans** without code changes (just add a `.md` file in the right directory)
- Discovery is built-in — `assume_identity` with no args lists all available identities
- **Context window friendly** — agents only pay the token cost of what they actually consult
- Patterns encode expert reasoning, not facts — genuine differentiation from RAG/prompt-template approaches
- Fits the hexagonal architecture cleanly: interface in core, adapter in adapters, wiring in wire
- Identity authoring has a dedicated skill (`.opencode/skills/identity-authoring/`) that enforces quality

### Negative

- Costs one iteration per `load_identity_section` call — the agent spends a step fetching resources instead of working
- No guarantee the agent will consult when it should — autonomy cuts both ways
- Simple string search (no embeddings) does not scale to hundreds of patterns — acceptable for dozens, not thousands
- Pattern quality is a continuous maintenance burden — bad patterns degrade the system
- File-based library has no hot-reload — patterns are read at construction time
- One identity per session limits multi-domain tasks (acceptable v1 tradeoff)

## Alternatives Considered

### Markdown patterns library (rejected — see ADR-004)

ADR-004 originally proposed a `PatternLibrary` with markdown files organized by topic (`debugging/`, `architecture/`), consulted via a single `ConsultPatternsTool`. After the design phase, we pivoted:

- Topics became identity archetypes (the agent's _role within a domain_, not a category of patterns)
- A single `consult_patterns` tool split into `assume_identity` (profile) + `load_identity_section` (resources)
- Markdown-only became JSON profile + markdown subdirectories

ADR-004 is preserved for historical reference, marked `Superseded by ADR-006`.

### Patterns as TypeScript objects (rejected)

Define patterns as TypeScript objects in source files. Rejected: requires recompilation for every pattern change, harder for non-developer contributors, decouples the library from version control.

### Vector search / embeddings for retrieval (rejected)

Use semantic similarity to find patterns. Rejected at v1 scale (dozens of patterns, not thousands). The cost (embedding model, vector store, similarity threshold) outweighs the value. Revisit if the library grows past 50 identities.

### Identity injection into system prompt (deferred — evolution path)

Classify the task and inject relevant identity content into the system prompt before the first `model.chat()` call. Would guarantee the agent always operates with patterns, but requires a task classifier (another ML problem). Deferred to a future phase when classification is feasible. `assume_identity` (the agent's call) coexists with future automatic injection (the system's call).

### Multi-identity per session (rejected for v1)

Allow the agent to switch identities mid-session (e.g., assume `senior-debugger`, then switch to `security-reviewer` after the bug is found). Would require runtime state tracking and explicit "drop current identity" semantics. Not justified by current use cases. If a future task requires it, the support is additive — the `IdentityRegistry` is the same; the runtime just tracks an extra field.

## Revert

To revert, remove:

- `src/core/identities/` (interface + types)
- `src/adapters/identities/` (FileIdentityRegistry)
- `src/adapters/tools/system/assume_identity.tool.ts`
- `src/adapters/tools/system/load_identity_section.tool.ts`
- `src/wire/identities.wire.ts`
- `identities/` directory
- `Config.identitiesDir` (revert to no config option)
- `ToolName.ASSUME_IDENTITY`, `ToolName.LOAD_IDENTITY_SECTION`, and their descriptions
- `.opencode/skills/identity-authoring/`
- `tests/core/identities/`, `tests/adapters/identities/`, `tests/integration/seed_identities.test.ts`, `tests/wire/identities.wire.test.ts`
- This ADR
- Update ADR-004 back to `Proposed` (it would no longer be superseded)

The runtime, agent, loop, and core abstractions are unaffected. The two tools are removed from `ToolsWire`.

## Changelog

- 2026-06-29: Accepted. ADR-004 superseded.
