# agents-runtime

> Learn agent engineering by building from primitives — not by wrapping LangChain.

[![CI](https://github.com/AlvaroVFon/agents-runtime/actions/workflows/ci.yml/badge.svg)](https://github.com/AlvaroVFon/agents-runtime/actions/workflows/ci.yml)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)

A pedagogical agent runtime built from scratch in TypeScript. Hexagonal
architecture, swappable LLM providers, tool system, observable execution
via an EventBus, and a **swappable reasoning profile (Identity) layer**
that the agent discovers and assumes autonomously.

<!-- TODO: add a demo GIF. Record with: asciinema rec demo.cast; agg demo.cast demo.gif -->

> **Status:** active development. The runtime, tool system, identities and test suite are
> usable today; the Workflow SDK and some observability tooling are still in progress.
> The roadmap is public in [ROADMAP.md](ROADMAP.md).

## Why this exists

Most "agent frameworks" are thin wrappers over an LLM SDK with sprinkled
magic strings. This project does the opposite: it implements an agent
runtime from zero using **hexagonal architecture**. Every architectural
decision is documented as an ADR (Architecture Decision Record) and every
non-obvious discovery is captured in a learning doc.

The goal is not to compete with LangChain or AutoGen on feature surface.
The goal is to **make every layer of an agent runtime explicit, named,
and decoupled** — so that anyone reading the source can see how the
pieces fit together.

## The differentiator: Identities

Most agent systems treat reasoning as part of the system prompt. This
project separates **role** (the structural "who" — builder, planner,
reviewer) from **identity** (the reasoning "how" — hypothesis-driven
debugger, tradeoff-driven architect).

The agent gets a **catalog** of available identities injected into its
system prompt at bootstrap. When the task matches an identity's domain,
the agent calls `push_identity` to activate that profile (pushing it onto
an identity stack). When it needs deeper guidance, it calls
`load_identity_section` to pull a specific reasoning framework. The agent
can `pop_identity` to revert to the previous identity or to base reasoning.

```mermaid
flowchart LR
    Bootstrap[Bootstrap] -->|injects catalog| System[System prompt]
    System -->|task arrives| Agent
    Agent -->|calls tool| Push[push_identity]
    Push -->|returns profile| Agent
    Agent -->|calls tool| Section[load_identity_section]
    Section -->|returns reasoning frameworks| Agent
    Agent -->|reasons + acts| Output
    Agent -->|later| Pop[pop_identity]
    Pop -->|reverts stack| Agent
```

The library is markdown-heavy but the schema is JSON-typed. Every
identity has a validated `identity.json` profile and optional
subdirectories of `.md` files:

```
identities/
  senior-debugger/
    identity.json              ← profile (always loaded)
    principles/                ← reasoning frameworks, on-demand
      hypothesis-driven.md
      binary-search-isolation.md
    anti-patterns/             ← what to avoid, on-demand
    examples/                  ← worked walkthroughs, on-demand
    references/                ← bibliography, on-demand (optional)
```

Three seed identities ship with the repo: `senior-debugger`,
`system-architect`, `security-reviewer`. See
[`.opencode/skills/identity-authoring/`](.opencode/skills/identity-authoring/SKILL.md)
for how to author new ones.

## Quick start

Requires Node.js 26+ and pnpm 11+.

```bash
git clone https://github.com/AlvaroVFon/agents-runtime.git
cd agents-runtime
pnpm install

# Configure at least one provider (Ollama or OpenAI-compatible)
export OLLAMA_HOST=http://127.0.0.1:11434
# or
export OPENAI_API_KEY=sk-...
export OPENAI_BASE_URL=https://api.openai.com/v1
export DEFAULT_MODEL_ID=openai:gpt-4o-mini

pnpm start                          # runs the demo review task
pnpm start reviewer                 # use the reviewer agent
pnpm start builder ollama:llama3.1:8b   "fix the race condition in src/wire/wire.ts"
```

`pnpm start --help` shows the full CLI surface.

## What you get

- **Hexagonal architecture** — ports in `src/core/`, adapters in
  `src/adapters/`, composition root in `src/wire/`
- **Swappable LLM providers** — Ollama and OpenAI-compatible (OpenAI,
  OpenRouter, OpenCode Go/Zen) pluggable behind the same port
- **Tool system** — atomic capabilities with parse/safe/execute pipeline,
  guardrails for destructive bash and sensitive files, abort signal
  propagation
- **EventBus** — observable execution with subscribers (console
  timeline, stats collector, file event store). Strict per-layer
  emission matrix ([ADR-010](docs/adrs/010-event-ownership.md))
  pins which layer owns which event type.
- **Identities** — swappable reasoning profiles the agent discovers and
  assumes autonomously (see above)
- **Session isolation** — fresh timestamp per run, isolated history
  and event files
- **Native test runner** — `node:test` + `node:assert`, zero test
  framework dependency
- **3 runtime dependencies** — just the LLM SDKs and `tsx`

## Modules

| Module                                    | Role                                               |
| ----------------------------------------- | -------------------------------------------------- |
| [`identities/`](identities/README.md)     | Reasoning profiles the agent discovers and assumes |
| [`src/core/`](src/core/README.md)         | Domain contracts and ports — the inner hexagon     |
| [`src/app/`](src/app/README.md)           | Application layer — CLI entry point and commands   |
| [`src/adapters/`](src/adapters/README.md) | Concrete implementations — the outer hexagon       |
| [`src/wire/`](src/wire/README.md)         | Composition root — dependency wiring               |

## Architecture

The runtime sits at the center. Agents wrap the LLM call, models are
resolved from a providers registry, tools are scoped per agent, and the
EventBus makes every step observable. Below the runtime, system tools
provide filesystem and shell access, and the identity system injects
reasoning profiles on demand.

```mermaid
flowchart TB
    subgraph Runtime
        Loop[StepLoop]
        RT[Runtime<br/>state machine]
        Agents[Agents Registry]
        Tools[Tool Registry]
        EB[EventBus]
    end

    subgraph Providers
        O[Ollama]
        OP[OpenAI-compatible]
    end

    subgraph Tools
        Bash[BashTool]
        Read[ReadFileTool]
        Write[WriteFileTool]
        List[ListDirTool]
        Grep[GrepTool]
    end

    subgraph Identities
        ID[IdentityRegistry]
        IC[IdentityContext]
        Push[push_identity]
        Pop[pop_identity]
        LIS[load_identity_section]
    end

    Loop --> RT
    RT --> Agents
    Agents --> Tools
    RT --> EB
    Agents --> O
    Agents --> OP
    Tools --> Bash
    Tools --> Read
    Tools --> Write
    Tools --> List
    Tools --> Grep
    Tools --> Push
    Tools --> Pop
    Tools --> LIS
    Push --> ID
    Push --> IC
    Pop --> IC
    LIS --> ID
```

For a deeper view of the architecture, the step flow, and the identity
system, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## How to learn from this repo

A recommended reading order for someone new to the codebase:

1. **[`src/index.ts`](src/index.ts)** — the CLI entry point. Twenty
   lines that show the entire bootstrap pattern.
2. **[`src/wire/wire.ts`](src/wire/wire.ts)** — the top-level
   composition root. See how the sub-wires (`ProvidersWire`,
   `ToolsWire`, `AgentsWire`, etc.) are composed.
3. **[`src/core/runtime/runtime.ts`](src/core/runtime/runtime.ts)** —
   the orchestrator. Read this with the
   [`runtime.md`](docs/core/runtime.md) component doc side-by-side.
4. **[`docs/adrs/006-identities.md`](docs/adrs/006-identities.md)** —
   the ADR for the Identity system. The differentiator of the project.
5. **[`identities/senior-debugger/`](identities/senior-debugger/)** — a
   real identity. Read `principles/hypothesis-driven.md` to see what a
   "reasoning pattern" looks like in practice.
6. **[`.opencode/skills/identity-authoring/`](.opencode/skills/identity-authoring/SKILL.md)** —
   how to author new identities. The skill enforces a 3-line
   anti-platitude check.

The `docs/` directory has component docs for every core module
(`docs/core/`) and every meaningful adapter (`docs/adapters/`). The
pattern is minimal: **Responsibility + Role + Dependencies**.

## Identity authoring

Identities are directories under `identities/`. Each one has:

- `identity.json` — name, tagline, description, role affinity
- `principles/` — reasoning frameworks (always non-obvious, never
  platitudes)
- `anti-patterns/` — what to avoid
- `examples/` — worked walkthroughs
- `references/` — bibliography (optional)

The [identity-authoring skill](.opencode/skills/identity-authoring/SKILL.md)
walks you through authoring one, with a 3-line anti-platitude check
that runs in the test suite.

## Scripts

| Script                | What it does                                             |
| --------------------- | -------------------------------------------------------- |
| `pnpm start`          | Runs the demo task with default agent and model          |
| `pnpm start pipeline` | Runs the plan→build→review pipeline on the demo task     |
| `pnpm dev`            | Runs with `tsx watch` for development                    |
| `pnpm test`           | Runs all tests via `node:test`                           |
| `pnpm test:coverage`  | Same, with coverage report (90% required per feature)    |
| `pnpm typecheck`      | Runs `tsc --noEmit` with strict mode                     |
| `pnpm lint`           | Runs `oxlint` with TypeScript + Unicorn + OXC plugins    |
| `pnpm format`         | Runs `oxfmt --write`                                     |
| `pnpm check`          | Runs lint + typecheck + format check + tests (use in CI) |
| `pnpm build`          | Builds the library to `dist/`                            |

## End-to-end test with real Ollama

The unit tests use stub models. To verify the full stack — Wire,
`FileEventStore`, real Ollama SDK, real model — there is an opt-in
smoke test:

```bash
# 1. Make sure Ollama is running locally (default: http://127.0.0.1:11434)
ollama serve &
ollama pull qwen2.5:3b

# 2. Run the smoke test
E2E_REAL_OLLAMA=1 E2E_OLLAMA_MODEL=qwen2.5:3b pnpm test tests/integration/real_ollama.test.ts
```

The test runs the `PlanBuildReviewLoop` end-to-end with a trivial
task ("Reply with the single word: pong"), then reads back the
events JSONL and asserts the documented sequence is present
(`RUNTIME_START` → `AGENT_START` → `WORKFLOW_START` → …
→ `WORKFLOW_COMPLETE` → `AGENT_COMPLETE` → `RUNTIME_STOP`, plus
at least one `AGENT_SWITCH`).

The test is skipped by default so CI stays deterministic. Use it as
a manual smoke check after touching the loop, the runtime, or the
event payload.

## Project state

17 of 20 planned phases complete, with Phase 14 (agentic loop
pipeline) closed in this iteration. See [`ROADMAP.md`](ROADMAP.md) for
the full picture.

## License

ISC.
