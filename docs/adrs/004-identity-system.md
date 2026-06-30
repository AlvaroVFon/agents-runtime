# ADR-004: Identity System — Reasoning Pattern Library

## Status

Superseded by ADR-006

## Context

### The problem with static agent identity

Every agent in the runtime has a fixed identity defined as a static string:

```ts
export enum AgentSystem {
  PLANNER = 'You are a planner agent that can create plans and strategies to achieve goals.',
  BUILDER = 'You are a builder agent that can create and build solutions to problems.',
  REVIEWER = 'You are a reviewer agent that can review and provide feedback on plans and solutions.',
  // ...
}
```

This identity is prepended to every `model.chat()` call as the system prompt (see `SimpleAgent.execute`). It never changes regardless of the task. A builder agent debugging a race condition uses the same identity as a builder agent designing a REST API.

This is limiting because **expert reasoning is domain-specific**. An expert debugger doesn't just "know more facts" — they think _differently_ about the problem: they form hypotheses, design experiments, isolate variables. An expert architect thinks in tradeoffs, non-functional requirements, and constraint satisfaction. The reasoning strategy should adapt to the problem, but the current identity system is static.

### What this is — and what it is NOT

The identity system is a **library of reasoning patterns** organized by topic that the agent consults on-demand. Each pattern encodes a _framework for how to think_ about a class of problems — not facts about the domain.

| Concept                      | What it encodes              | Example                                                         |
| ---------------------------- | ---------------------------- | --------------------------------------------------------------- |
| **Reasoning pattern** (this) | HOW to think about a problem | "Form a hypothesis, design an experiment, isolate one variable" |
| Knowledge / RAG              | WHAT to know about a domain  | "useEffect runs after render"                                   |
| Prompt template              | WHAT to say in a response    | "Write a function that {{task}}"                                |
| Project rules                | WHAT constraints apply       | "Use pnpm, tests in node:test, files follow name_role.ts"       |
| System prompt                | WHO the agent is             | "You are a builder agent"                                       |

The distinction is **reasoning vs knowledge**. RAG gives the agent more facts. The identity system gives the agent better _thinking strategies_. A senior engineer's advantage over a junior is not factual knowledge — it's the reasoning frameworks they've internalized through experience. This system encodes those frameworks.

### Why this is a differentiator

Most agent frameworks treat the system prompt as a static string. Some use prompt templates (LangChain) or project rules (Cursor). None that we've seen treat _reasoning strategies_ as a first-class, consultable resource that the agent pulls on-demand.

The closest analog is how experts work: when faced with an unfamiliar problem, an expert reaches for a mental framework — "let me think about this as a tradeoff analysis" or "I'll approach this with hypothesis-driven debugging." The identity system makes this explicit and consultable.

**The value is entirely dependent on pattern quality.** A library of platitudes ("be thorough", "consider edge cases") is worse than no library — it wastes an iteration and adds noise. A library of concrete, actionable reasoning frameworks is a genuine differentiator. See "Pattern quality" below.

## Decision

Implement the identity system as a **ConsultPatternsTool** — a tool the agent calls on-demand to retrieve reasoning patterns relevant to the current problem.

### Architecture: Option A — Tool (chosen)

The agent consults patterns via a tool call, exactly like it calls ReadFile or Bash. The agent decides when and what to consult.

```
Agent → model.chat() → model decides to call consult_patterns({topic: "debugging"})
                    → ConsultPatternsTool.execute()
                    → FilePatternLibrary.resolve("debugging")
                    → returns patterns as markdown text
                    → agent reads patterns, enriches reasoning
                    → continues with next step
```

### Core interfaces

```ts
// src/core/patterns/pattern.types.ts

export interface ReasoningPattern {
  topic: string
  name: string
  framework: string // step-by-step approach
  heuristics: string[] // rules of thumb within the framework
  antiPatterns: string[] // what NOT to do
}

// src/core/patterns/pattern_library.interface.ts

export interface PatternLibrary {
  listTopics(): string[]
  resolve(topic: string): ReasoningPattern[]
  search(query: string): ReasoningPattern[]
}
```

`PatternLibrary` lives in `src/core/` — zero dependencies, pure interface. This follows the hexagonal dependency rule.

### Adapter

```ts
// src/adapters/patterns/file_pattern_library.adapter.ts

export class FilePatternLibrary implements PatternLibrary {
  constructor(private readonly rootDir: string) {}

  listTopics(): string[] {
    // reads subdirectory names under rootDir
  }

  resolve(topic: string): ReasoningPattern[] {
    // reads all .md files under rootDir/<topic>/
    // parses YAML frontmatter + markdown sections
  }

  search(query: string): ReasoningPattern[] {
    // simple string matching on topic + name + framework
    // no embeddings, no vector search — YAGNI for dozens of patterns
  }
}
```

### Pattern file format

Each pattern is a markdown file with YAML frontmatter:

```markdown
---
topic: debugging
name: hypothesis-driven-debugging
---

## Framework

1. Reproduce the issue reliably
2. Form a hypothesis about the root cause
3. Design an experiment that tests the hypothesis
4. Execute the experiment
5. If confirmed → fix; if not → new hypothesis

## Heuristics

- Start with the simplest hypothesis
- Isolate one variable at a time
- Check recent changes first (git log, git diff)
- Binary search for the offending commit or line

## Anti-patterns

- Do not change multiple things at once
- Do not fix symptoms without understanding the cause
- Do not add logging everywhere — target the hypothesis
```

### File structure

```
patterns/                          ← project root, not src/
  debugging/
    hypothesis-driven.md
    binary-search-isolation.md
    divide-and-conquer.md
  architecture/
    tradeoff-analysis.md
    non-functional-requirements.md
    adr-driven-design.md
  code-review/
    correctness-first.md
    security-review.md
    performance-review.md
  planning/
    wbs-decomposition.md
    dependency-mapping.md
    critical-path.md
  refactoring/
    safe-transformations.md
    test-first-refactor.md
```

Each topic is a directory. Each pattern is a `.md` file. Adding a new pattern requires zero code changes — just create a file in the right directory. This makes the library extensible by humans without touching the codebase.

### ConsultPatternsTool

```ts
// src/adapters/tools/system/consult_patterns.tool.ts

interface ConsultPatternsArgs {
  topic?: string // exact match: "debugging", "architecture"
  query?: string // free search across all patterns
}
```

Behavior:

- **`{topic: "debugging"}`** → returns all patterns for that topic, formatted as markdown
- **`{query: "race condition"}`** → searches across all patterns for matches
- **`{}` (no args)** → returns the catalog of available topics (lets the agent discover what exists)

The tool returns patterns as formatted markdown text. The agent reads them and incorporates the reasoning strategies into its approach for subsequent steps.

### DI flow

```
PatternsWire
  ├── new FilePatternLibrary("patterns/")
  └── new ConsultPatternsTool(patternLibrary)
         ↓
  ToolsWire.register(consultPatternsTool)
         ↓
  Runtime calls tool.execute() when the agent invokes it
```

`PatternLibrary` is injected into `ConsultPatternsTool` via constructor. `PatternsWire` assembles both. `ToolsWire` registers the tool alongside Bash, ReadFile, etc. The runtime does not change — it's just another tool.

### Why Option A (Tool) over alternatives

| Criterion               | Option A (Tool)               | Option B (Injection)           | Option C (Pipeline step)     |
| ----------------------- | ----------------------------- | ------------------------------ | ---------------------------- |
| Agent autonomy          | High — agent decides          | Low — system decides           | Medium — pipeline decides    |
| Changes to Runtime      | None                          | Moderate (prompt enrichment)   | Moderate (new step type)     |
| Changes to Agent        | None                          | Moderate (system prompt build) | None                         |
| Buildable now           | Yes                           | No (needs task classifier)     | No (needs Fase 14 pipeline)  |
| Iteration cost          | 1 per consultation            | 0 (injected before step 1)     | 1 (pre-step)                 |
| Guarantee patterns used | No — agent may not consult    | Yes — always present           | Yes — step runs before agent |
| Discovery               | Yes (no-args returns catalog) | No (only injected ones)        | No (only classified ones)    |

**Option A is chosen because:**

1. It's buildable today without touching Runtime or Agent — zero architectural impact
2. Agent autonomy is higher — the agent decides when consulting is worth an iteration
3. Discovery is built-in — the agent can explore what patterns exist before committing
4. It validates the concept before investing in classification (B) or pipeline integration (C)

**The tradeoff:** the agent might not consult when it should. This is acceptable for a first version — if the patterns are good, the agent will learn to consult them. If they're not good, no integration strategy fixes that.

### Pattern quality — the make-or-break factor

The identity system's value is **entirely dependent on pattern quality**. This cannot be overstated.

**Good pattern** (concrete, actionable, specific):

```markdown
## Framework

1. Reproduce the issue reliably
2. Form a hypothesis about the root cause
3. Design an experiment that tests ONE hypothesis
4. Execute the experiment
5. If confirmed → fix; if not → new hypothesis

## Heuristics

- Start with the simplest hypothesis (Occam's razor)
- Isolate one variable at a time
- Check recent changes first (git log, git diff)
- Binary search: git bisect for the offending commit

## Anti-patterns

- Do not change multiple things at once
- Do not fix symptoms without understanding the cause
- Do not add logging everywhere — target the hypothesis
```

**Bad pattern** (platitudes any LLM already knows):

```markdown
## Framework

1. Think about the problem
2. Come up with a solution
3. Implement it

## Heuristics

- Be thorough
- Consider edge cases

## Anti-patterns

- Don't be careless
```

A library of bad patterns is worse than no library — it wastes an iteration and adds noise to the context window. Every pattern must pass the test: **"Would a senior engineer find this framework actionable, or is it obvious?"** If it's obvious, it doesn't belong in the library.

### Seed content

The initial `patterns/` directory will contain 5 topics with 2-3 patterns each:

| Topic        | Patterns                                                          |
| ------------ | ----------------------------------------------------------------- |
| debugging    | hypothesis-driven, binary-search-isolation, divide-and-conquer    |
| architecture | tradeoff-analysis, non-functional-requirements, adr-driven-design |
| code-review  | correctness-first, security-review, performance-review            |
| planning     | wbs-decomposition, dependency-mapping, critical-path              |
| refactoring  | safe-transformations, test-first-refactor                         |

Each pattern must be concrete enough that a senior engineer would find it useful as a checklist — not a platitude.

## Consequences

### Positive

- Agent identity becomes **dynamic** — reasoning strategy adapts to the problem, not a static string
- Zero changes to Runtime, Agent, or Loop — the tool contract absorbs the complexity
- Library is extensible by humans without code changes (just add `.md` files)
- Discovery built-in — agent can explore the catalog before committing to a topic
- Patterns encode expert reasoning, not just facts — genuine differentiation from RAG/prompt-template approaches
- Fits the hexagonal architecture cleanly: interface in core, adapter in adapters, wiring in wire

### Negative

- Costs one iteration per consultation — the agent spends a step fetching patterns instead of working
- No guarantee the agent will consult when it should — autonomy cuts both ways
- Simple string search (no embeddings) won't scale to hundreds of patterns — acceptable for dozens, not thousands
- Pattern quality is a continuous maintenance burden — bad patterns degrade the system
- File-based library has no hot-reload — patterns are read at construction time (first version)

## Alternatives Considered

### Option B — Automatic injection into system prompt

The runtime classifies the task and injects relevant patterns into the system prompt before the first `model.chat()` call. Guarantees patterns are always present, no iteration cost.

**Rejected for now** because:

- Requires a task classifier (another ML problem — what topic does this task belong to?)
- May inject irrelevant patterns if classification is wrong
- Reduces agent autonomy — the system decides, not the agent
- No discovery — the agent can't explore what's available

**Deferred as evolution path** — see below. When task classification exists (either via a lightweight classifier agent or via explicit task metadata), Option B becomes viable as an _additional_ layer on top of A.

### Option C — Pipeline step (EnrichPatternsStep)

In the pipeline (Fase 14), a dedicated step classifies the task and enriches the context with patterns before the main agent runs. Cleanest separation of concerns.

**Rejected for now** because:

- Depends on Fase 14 (Pipeline agentic loop) which doesn't exist yet
- Can't be built independently today

**Deferred as evolution path** — when the pipeline exists, an `EnrichPatternsStep` can orchestrate classification + enrichment as a first-class pipeline stage.

### Vector search / embeddings for pattern retrieval

Use a vector DB (or in-memory embeddings) to find semantically similar patterns for a given query.

**Rejected** — the pattern library will contain dozens of patterns, not thousands. Simple string matching on topic + name + framework content is sufficient. Vector search adds complexity (embedding model, vector store, similarity threshold) without proportional value at this scale. If the library grows to hundreds of patterns, this decision should be revisited.

### Patterns as code (TypeScript objects instead of markdown files)

Define patterns as TypeScript objects in source files instead of markdown.

**Rejected** — markdown files are human-readable, human-writable, and don't require code changes to add or modify patterns. A contributor can add a pattern by creating a `.md` file. Code-based patterns would require recompilation and pull requests for every pattern change. The file-based approach keeps the library decoupled from the codebase.

## Evolution Path

### Phase 1 — Option A (this ADR, Fase 16)

ConsultPatternsTool. Agent consults on-demand. Validates the concept and the pattern library.

### Phase 2 — Option B (automatic injection)

When task classification exists:

- Lightweight classifier (either a dedicated classifier agent or explicit `task.topic` metadata in the task)
- Runtime enriches the system prompt with relevant patterns before step 1
- No iteration cost — patterns are present from the start
- **Does not replace A** — A and B coexist. B provides a baseline; A lets the agent consult additional topics mid-run.

### Phase 3 — Option C (pipeline step)

When the pipeline (Fase 14) exists:

- `EnrichPatternsStep` as a first-class pipeline stage
- Classifies task → resolves patterns → enriches context → passes to main agent
- Cleanest orchestration, but requires pipeline infrastructure

### Phase 4 — Agent-specific default patterns

Certain agents have default pattern affinities:

- `REVIEWER` defaults to `code-review` patterns
- `PLANNER` defaults to `planning` patterns
- `BUILDER` defaults to `debugging` + `architecture` patterns

These defaults are consulted automatically (B-style) but the agent can still consult other topics (A-style). This is the convergence of A + B + agent identity.

### Phase 5 — Pattern quality metrics

Track which patterns are consulted, which are acted upon, and which correlate with better outcomes. Use this to prune bad patterns and promote good ones. Requires observability (Fase 15).

## Revert

To revert, remove:

- `src/core/patterns/` (interface + types)
- `src/adapters/patterns/` (FilePatternLibrary adapter)
- `src/adapters/tools/system/consult_patterns.tool.ts`
- `src/wire/patterns.wire.ts`
- `patterns/` directory (optional — can keep the content for reference)
- Registration in `ToolsWire`

The runtime, agent, and loop are unaffected — `ConsultPatternsTool` is just another tool in the registry.

## Changelog

- 2026-06-29: Initial draft (proposed)
- 2026-06-29: Superseded by ADR-006. The original idea of a patterns library with markdown files organized by topic evolved into the identity model: a profile (JSON) + subdirectories of markdown resources, accessed via two coordinated tools (`assume_identity` + `load_identity_section`). See ADR-006 for the accepted design.
