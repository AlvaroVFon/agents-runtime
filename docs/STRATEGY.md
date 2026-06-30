# Strategy

Roadmap for the **application layer** that sits on top of the
agent-runtime core. Companion to [`ROADMAP.md`](../../ROADMAP.md)
(which covers the core phases) and [`docs/adrs/`](./adrs/) (which
captures accepted decisions).

This document is **strategic, not tactical**. It maps the
consolidation work that the core still needs before it can be safely
exposed to external consumers, and the application layers that we can
build on top of it once that consolidation is done.

## Status

- **Core**: 18/19 phases complete (Phase 18 partial — stable sessionId done; caller sessionId and replay pending — see `ROADMAP.md`)
- **Application layer**: not started
- **This document**: map of options, not an implementation plan

---

# Part 1 — What to consolidate in the core before opening it

The core is feature-complete enough to be consumed, but several gaps
make it risky to expose to external consumers right now. Each gap is
labeled **[Blocker]** / **[Should-fix]** / **[Nice-to-have]**.

## 1.1 [Blocker] No public API surface

- Today the only entry point is `src/index.ts` (the CLI demo)
- Consumers need: a stable import path, semantic versioning, an
  explicit "public API" vs "internal" boundary
- See [ADR-005](./adrs/005-tool-contract.md) for the pattern applied
  to the `Tool` contract; the same idea needs to apply to `Wire`,
  `Loop`, `Runtime`
- **Concrete action**: add `src/index.public.ts` (or a single
  `src/index.ts` re-export boundary) that re-exports only what
  consumers should use. Mark other exports as internal.

## 1.2 [Blocker] `Wire` is a god class

- `src/wire/wire.ts` instantiates 7 sub-wires inline and does not
  accept any of them as constructor arguments
- Consumers who want a custom composition (e.g. one custom provider
  and the rest from the defaults) cannot inject their own
- **Concrete action**: extend `WireConfig` to accept pre-built
  sub-wires (e.g. `providers?: ProvidersWire`, `agents?: AgentsWire`).
  When provided, the sub-wire is used; when omitted, the default
  factory builds it. This is the same pattern as the current
  `configPath` field.

## 1.3 [Blocker] No consumer can inspect or cancel runtime state mid-run

- `Runtime.getState()` exists, but the `Loop` interface does not
  expose it. Same for `Runtime.cancel()`
- Consumers building a TUI, web UI, or bot cannot show live state
  or cancel a long-running task
- **Concrete action**: extend the `Loop` interface with
  `getState(): RuntimeState` and `cancel(): void`. Both methods
  are pass-throughs to the underlying `Runtime`.

## 1.4 [Should-fix] Streaming is wired in types but not used

- `StreamChunk` exists in `src/core/model/types.ts`
- Both providers (`OpenAI` and `Ollama`) implement `chatStream`
- But `Runtime.executeAgent` calls `agent.execute()` which calls
  `model.chat()`, never `model.chatStream()`
- Consumers wanting token-by-token output (essential for any UI
  with perceived latency) cannot get it
- **Concrete action**: add `Runtime.streamStep(): AsyncIterable<StreamChunk>`
  (or a `Loop.stream()` method) that wraps `chatStream` and re-emits
  chunks via the `EventBus` as `MODEL_STREAM_CHUNK` events. The
  existing `step()` stays as the non-streaming API.

## 1.5 [Should-fix] Session lifecycle is implicit

- `SessionWire` generates a `sessionId` at construction time and
  never reuses it; sessions are write-only
- Consumers wanting "resume session X" or "list all sessions" have
  no API
- **Concrete action**: accept an optional `sessionId` in
  `WireConfig` (default: generate). Add a `Wire.replaySession(id)`
  factory that rebuilds a `Wire` whose `JsonlHistory` reads the
  existing session file instead of starting empty.
- **Status (2026-06-30, ADR-012)**: the "stable `sessionId`" half is
  closed. `ExecutionContext.sessionId` is `readonly` and set once at
  construction from the wire; `Runtime.start()` no longer rotates it
  via `reset()`. All per-session artifacts now live under
  `sessionsDir/<concern>/<id>.jsonl` (events, history, metrics, logs)
  with no shared cross-session file. The remaining work — accepting a
  caller-supplied `sessionId` via `WireConfig`, exposing
  `Wire.replaySession(id)` to rebuild from a previous run, and
  listing existing sessions — is still open.

## 1.6 [Should-fix] `EventStore` is a circular buffer

- `FileEventStore` keeps the last N events in memory; once the
  buffer rolls over, older events are gone from the in-memory
  cache (though still on disk in the JSONL file)
- For audit-heavy use cases (CI, SDK in a server) consumers want
  full history, not "last N"
- **Concrete action**: document the trade-off explicitly in the
  adapter doc, expose `EventStoreMax` as a config knob (already
  exists), and add a "disk-only" mode that does not keep an
  in-memory mirror at all.

## 1.7 [Nice-to-have] No public types documented for the result format

- `RuntimeResult` has 5 fields (`output`, `stopReason`, `iterations`,
  `toolCallsExecuted`, `usage`, `durationMs`); consumers have to
  read the source to know what they mean
- **Concrete action**: add JSDoc to `RuntimeResult`, `StepResult`,
  `RuntimeState`, and the `StopReason` enum members.

## 1.8 [Nice-to-have] Error type is plain `Error`

- All runtime errors are `new Error('...')`; consumers cannot
  distinguish "agent not found" from "model not found" from
  "abort signal received" from "context trim failed"
  programmatically — they have to string-match the message
- **Concrete action**: introduce a `RuntimeError` hierarchy in
  `src/core/runtime/exceptions.ts` with subtypes for each
  failure mode. The runtime throws the specific subtype; the
  generic `Error` becomes the fallback for adapter errors.

## 1.9 [Nice-to-have] No example consumers in the repo

- The CLI is the only example; consumers cannot see idiomatic
  usage without reading the `Wire` source
- **Concrete action**: add `examples/` directory with at minimum:
  - `examples/minimal.ts` — `new Wire().createLoop().execute(...)`
    and a one-line event handler
  - `examples/replay.ts` — read a `sessions/<id>_events.jsonl` and
    print the timeline (uses `FileEventStore` directly)

---

# Part 2 — Application layers we can build

Each option is described by: **what it is**, **what core surface it
consumes**, **effort estimate**, **when to build**, **pros**,
**cons**, and any **gaps it depends on** (from Part 1).

The order below reflects the recommended priority: start with the
simplest, lowest-dependency surfaces, then grow into richer ones.

## 2.1 CLI (one-shot, current state)

**What it is**: the current `src/index.ts`. Reads args, executes one
task, prints the result, exits. Non-interactive.

**Core used**: `Wire`, `Loop.execute`, `ConsoleLogger`,
`ConsoleEventSubscriber`, `FileEventStore` (background).

**Effort**: 0h — already done.

**Pros**: simple, deterministic, ideal for scripting and CI.

**Cons**: not conversational, no streaming, no cancellation from
stdin, no rich observability.

**Depends on**: nothing.

**Already shipped**: yes.

## 2.2 CLI (conversational REPL)

**What it is**: a terminal loop — the user types messages on stdin,
the agent responds, the history persists across turns. Ctrl-C
cancels the current run; Ctrl-D exits.

**Core used**: `Wire`, `Loop`, `History` (must persist across turns
in the same `Wire` instance), `EventBus` (subscribed for status).

**Effort**: 2-3h.

**Pros**: low cost, good demo, replaces the one-shot CLI as the
default entry point for human use.

**Cons**: single-session, no multi-agent, no concurrency.

**Depends on**: gap 1.3 (cancel from outside the loop).

## 2.3 Library / SDK public API

**What it is**: the `Wire`, `Loop`, and public types exported
through a stable import path, with documented public API and
semver discipline. Consumers can `import { Wire } from
'agent-runtime'` and embed the runtime in their own apps.

**Core used**: nothing new, only packaging and docs.

**Effort**: 4-6h (clean exports, JSDoc, examples).

**Pros**: any consumer can embed the runtime; the hexagonal
architecture pays off. Highest leverage per hour of work for
adoption.

**Cons**: requires discipline of API surface (no breaking changes
without a major version). Forces all of Part 1 gaps to be
addressed or explicitly deferred.

**Depends on**: gaps 1.1, 1.2, 1.7, 1.8.

**Status (2026-06-30)**: the _run-from-outside_ half of this gap
is closed. The CLI no longer requires being launched from the
package root: `RuntimePaths` (ADR-009) anchors identities, config,
and logs to the package, and the agent's exploration target is
`process.cwd()`. A new `cross_project` integration test pins the
contract. Remaining work: the _import-as-library_ half — clean
public exports, JSDoc, and semver discipline — is still open.

## 2.4 TUI with Ink

**What it is**: a terminal UI with three panels — input at the
bottom, model output in the main area, and a live event timeline
on the right side (driven by the `EventBus`). Status bar at the
top with iteration count, token usage, and elapsed time.

**Core used**: `Wire`, `Loop`, `EventBus` (subscribed to many
`EventType`s), streaming (gap 1.4) for the perceived-latency win.

**Effort**: 6-8h.

**Pros**: the best way to **show the `EventBus` visually**. Every
`RUNTIME_START`, `MODEL_REQUEST`, `MODEL_RESPONSE`, `TOOL_START`,
`TOOL_COMPLETE` becomes a line in the timeline. Pedagogy gold.

**Cons**: adds `ink` and its transitive `react` dependency — this
**breaks the "3 runtime deps" rule**. Requires an explicit decision
to allow it (or to find a TUI library that does not require
`react`).

**Depends on**: gaps 1.3, 1.4.

## 2.5 HTTP server + SSE + browser

**What it is**: a localhost HTTP server with two endpoints:
`POST /run` to start a loop, `GET /events` to stream the `EventBus`
via Server-Sent Events. A `public/index.html` (vanilla JS, no
framework) connects to `/events` with `EventSource` and renders the
timeline in a browser tab.

**Core used**: same as 2.4, plus a long-lived server process that
must manage the lifecycle of multiple `Wire` instances (or a
single one — depends on whether we want concurrent runs).

**Effort**: 8-12h.

**Pros**: zero new runtime deps (`node:http` + `node:stream` only).
Maximum visual impact. Ideal for screencasts and demos to a room.

**Cons**: more testing surface (server lifecycle, SSE
reconnection, error handling in the browser). Requires thinking
about cleanup and shutdown of `Runtime` instances.

**Depends on**: gaps 1.3, 1.4, 1.5.

## 2.6 Bot interface (Slack / Telegram / Discord)

**What it is**: the runtime listening to a chat platform. Each
incoming message is a turn; each conversation is a `Runtime`
instance. Multiple conversations in parallel = multiple `Runtime`
instances.

**Core used**: `RuntimeFactory` (one `Runtime` per conversation),
`EventBus` (per-conversation), session persistence per channel/thread.

**Effort**: 4-6h per platform.

**Pros**: real-world use case. Demonstrates multi-tenancy. Each
platform's bot API is well-documented and the surface is small.

**Cons**: each platform's SDK is a heavy dep (`@slack/bolt`,
`discord.js`, etc.) — the "3 deps" rule is firmly broken.
Requires Phase 18 (`RuntimeFactory`) to be implemented first,
which is the biggest blocker.

**Depends on**: Phase 18 (ROADMAP.md), gap 1.3.

## 2.7 Node REPL (exploration mode)

**What it is**: a one-liner that loads the `Wire` and the `loop`
into a Node REPL scope so the user can poke at the runtime
interactively:

```bash
node --import tsx -i examples/repl.ts
# Then in the prompt:
# > await loop.execute('builder', 'summarize src/')
# > runtime.getState()
# > bus.getStore()?.getAll()
```

**Core used**: nothing new — just an entry point script.

**Effort**: 30 min.

**Pros**: zero new code, the user gets the full power of Node REPL
plus the runtime. Best tool for someone learning the core.

**Cons**: requires that the user knows the Node REPL
(`--import`, top-level await, etc.).

**Depends on**: gap 1.9 (a minimal consumer example).

---

# Part 3 — Decision matrix

What to build first depends on the goal:

| Goal                                          | First option        | Why                                         |
| --------------------------------------------- | ------------------- | ------------------------------------------- |
| Replace the current CLI with something usable | **2.2 CLI REPL**    | Lowest cost, immediate human value          |
| Make the runtime embeddable by other projects | **2.3 Library/SDK** | Forces Part 1 to be done; highest leverage  |
| Best demo of the `EventBus`                   | **2.4 TUI**         | Visual timeline of every event in real time |
| Best demo for a talk or screencast            | **2.5 HTTP+SSE**    | Browser tab, zero deps, maximum impact      |
| Multi-tenant real-world use case              | **2.6 Bot**         | After Phase 18 lands                        |
| Personal exploration of the core              | **2.7 Node REPL**   | 30 min, full power of Node + the runtime    |

The recommended sequence if all of them are desired in order:

```
2.2  (CLI REPL)         ← replaces current CLI, 2-3h
  │
  ▼
2.3  (Library/SDK)      ← forces Part 1 gaps, 4-6h
  │
  ▼
2.7  (Node REPL)        ← 30 min, lives in examples/
  │
  ▼
2.4  (TUI)              ← pedagogical climax, 6-8h
  │
  ▼
2.5  (HTTP+SSE)         ← demo/promo asset, 8-12h
  │
  ▼
2.6  (Bot)              ← requires Phase 18 first
```

---

# Part 4 — What we explicitly defer

- **Phases 13, 14, 15, 17, 18 of the core** — see `ROADMAP.md`.
  These are the dependencies that block 2.4, 2.5, 2.6.
- **Bot interfaces** — deferred until Phase 18 (`RuntimeFactory`)
  is implemented.
- **Anything that requires cloud infrastructure** — the project
  stays local-first. A "hosted runtime" is out of scope.
- **Anything that breaks the "3 runtime deps" rule without an
  explicit decision** — the rule is in `AGENTS.md` and is
  pedagogical in nature. 2.4 (TUI with Ink) is the first option
  that requires breaking it; the decision must be conscious.

## Open questions

- [ ] Is "3 runtime deps" sacred, or can the TUI break it?
- [ ] Is the core API stable enough to commit to semver (2.3)?
- [ ] Do we publish to npm eventually (2.3) or stay GitHub-only?
- [ ] Which of 2.2, 2.3, 2.4, 2.5, 2.6, 2.7 is the actual first deliverable?
- [ ] What is the priority of Part 1 gaps (which to fix first)?
- [ ] Should the SDK (2.3) ship before any of the UI layers, or in parallel?
