# ADR-012: Stable sessionId and unified sessionsDir root

## Status

Accepted

## Context

The runtime had two related but distinct problems on the persistence
side:

1. **Session id rotation on every `Runtime.start()`.** `ExecutionContext.reset()`
   generated a fresh `randomUUID()` for both `sessionId` and `traceId`
   on each call. Because `Runtime.start()` calls `reset()`, every cycle
   of a `PlanBuildReviewLoop` (planner → builder → reviewer) had a
   different `sessionId` in event metadata. The on-disk events file was
   still one per wire boot, but the `metadata.sessionId` inside that
   file was inconsistent with the file's name, which broke
   correlation when the events file was loaded later.

2. **A shared cross-session `history.jsonl`.** `DefaultConfigService`
   defaulted `historyPath` to `${logsDir}/history.jsonl` — a single
   file that every session appended to. The file grew unbounded,
   mixed unrelated sessions, and made per-session inspection
   impossible without additional bookkeeping. The `JsonlHistory`
   adapter had a per-session branch (`${sessionId}.jsonl`) that was
   dead code because `historyPath` always won.

3. **Two separate roots (`sessionsDir` + `logsDir`) for what is
   conceptually one bundle.** `RuntimePaths` exposed both. The
   metrics collector wrote to `logs/session_<id>/metrics.jsonl`,
   events to `sessions/events/<id>.jsonl`, the logger (unwired) to
   `logs/session_<id>/events.jsonl`. Three different parent dirs for
   artifacts that all describe the same session.

The combination of (1) and (2) produced the symptom the user reported:
"many files in `sessions/`" (one events file per wire boot is
correct, but the inside of each file was inconsistent) and "shared
`logs/history.jsonl` accumulating all sessions" (the real on-disk
mess).

## Decision

### Identity: `sessionId` is wire-level and stable

- `ExecutionContext.sessionId` becomes `readonly` and is set once in
  the constructor. The `Wire` injects its own `sessionId` (from
  `SessionWire`) at construction.
- `ExecutionContext.reset()` no longer accepts or rotates a
  `sessionId`. It only rotates `traceId` and resets the
  `AbortController`. The signature changes from
  `reset(config, sessionId?)` to `reset(config)`.
- All events emitted by a `Runtime` over the whole wire lifetime
  share the same `metadata.sessionId`. Subsessions within the wire
  (a single `Runtime.start()` cycle) are identified by
  `metadata.traceId`. The loop layer's `workflowId` correlates
  stages of a `PlanBuildReviewLoop.execute()` call.
- The `EventBusAdapter.defaultSessionId` continues to be the wire's
  sessionId; the bus uses it as a fallback when the emit context
  omits one. The per-emit context's `sessionId` always wins when
  present (used by the loop layer to thread its own id when
  applicable).

### Layout: one root, subdirs by concern

- `RuntimePaths.logsDir` is **removed**. The only public path for
  tracing is `sessionsDir`.
- `FilePathsOptions.logsDir` and `AGENT_RUNTIME_LOGS_DIR` are
  removed. `Config.logsDir` and `Config.historyPath` are removed.
- The `sessionsDir` root holds four subdirectories:
  - `events/<sessionId>.jsonl` — `FileEventStore` (one per wire).
  - `history/<sessionId>.jsonl` — `JsonlHistory` (one per wire).
  - `metrics/<sessionId>.jsonl` — `MetricsCollector.flush()` on
    `RUNTIME_STOP` (one per wire).
  - `logs/<sessionId>.jsonl` — reserved for the `Logger` port
    (currently unwired; the `JsonlLogger` adapter writes here when
    given a `sessionId`).
- `JsonlHistory` no longer takes a `ConfigService` or reads
  `historyPath`. Its constructor is now `(logger, paths, sessionId, filePath?)`
  and the path is derived from `paths.sessionsDir + 'history' + sessionId.jsonl`.
  The optional `filePath` argument is the only escape hatch for
  callers that need a custom location; it is not exposed via
  `Config`.
- `MetricsCollector` takes `sessionsDir` (not `logsDir`) and writes
  to `${sessionsDir}/metrics/${sessionId}.jsonl`.
- `EventBusWire` takes `sessionsDir` as the 4th constructor argument
  (was `logsDir`). The `Wire` passes `sessionDir` to it.

### Consumers: CLI and wire alignment

- `agent-runtime inspect <sessionId>` reads from
  `sessionsDir/events/<id>.jsonl` (was: same path) and
  `sessionsDir/metrics/<id>.jsonl` (was: `${logsDir}/session_<id>/metrics.jsonl`).
- `agent-runtime` help drops the `AGENT_RUNTIME_LOGS_DIR` entry.
- The `Wire` passes its own `sessionId` to `ExecutionContext` at
  construction, so the `Wire.sessionId === ExecutionContext.sessionId`
  identity is guaranteed for the wire's lifetime.

## Consequences

### Positive

- One file per session across all concerns. To inspect a session,
  read `sessions/{events,history,metrics}/<id>.jsonl` — no cross-
  session mixing, no dead branches.
- `metadata.sessionId` is meaningful: it identifies the parent
  session, exactly as the file name suggests. Consumers (CLI,
  inspect, future UI, audit) can trust the value.
- The dead `logs/history.jsonl` shared file is gone. No more
  unbounded growth.
- `RuntimePaths` shrinks by one field. `Config` shrinks by two
  fields. Less surface for callers to mis-configure.
- The ADR-009 rule (path resolution lives in `FilePaths` and nowhere
  else) is now actually followed for the tracing side: the
  `JsonlHistory.resolveFilePath` no longer reads from `Config` at
  all, it just asks `paths.sessionsDir`.

### Negative

- **Breaking change in `RuntimePaths`**: `logsDir` is gone. Any
  external consumer reading `paths.logsDir` must migrate. The
  runtime has no external consumers in this repo (single-package,
  GitHub-only per STRATEGY §2.3's open question).
- **Breaking change in `Config`**: `logsDir` and `historyPath` are
  gone. Same caveat.
- **Breaking change in `JsonlHistory` constructor**: from
  `(logger, config, sessionId?, paths?)` to
  `(logger, paths, sessionId, filePath?)`. The `ConfigService` and
  `historyPath` mechanisms are removed (per decision above).
- **Breaking change in `EventBusWire` constructor**: 4th argument
  is now `sessionsDir` (was `logsDir`). The `Wire` updates in
  lockstep.
- **Breaking change in `MetricsCollector` options**: `logsDir` field
  renamed to `sessionsDir`.
- **Old `logs/history.jsonl` content is lost** (dev-time only, no
  production consumers).

### Migration

- Delete any pre-existing `logs/` directory. Its contents were
  either the shared `history.jsonl` (the bug) or stale
  `session_<id>/metrics.jsonl` directories.
- `sessions/events/<id>.jsonl` files remain valid (the file format
  did not change; only the file-name correlation is now correct).
- `sessions/events/<id>.jsonl` files from runs before this change
  may have events with mixed `metadata.sessionId` values inside
  them (the rotation bug). Re-running a session fixes the file.

## Alternatives Considered

### Keep `logsDir` as a separate root

Rejected. The two-root design was the source of the `history.jsonl`
problem: nothing prevented an adapter from writing to `logsDir`
without going through the per-session convention. A single root
makes the convention enforced: if you want to write tracing data,
you write under `sessionsDir/<concern>/<id>.jsonl`, full stop.

### Make `logsDir` an alias of `sessionsDir`

Rejected. Aliases add a second source of truth (which one is
"official"?) and a future bug surface (writing to the alias and
reading from the canonical path, or vice versa). The single-source
rule is cleaner: `sessionsDir` is the only root, the four subdirs
are the only children.

### Keep `historyPath` as a Config field for advanced users

Rejected. The escape hatch is available as a `filePath` argument to
`JsonlHistory`. Promoting it to `Config` re-introduces a
"configure your persistence path" UX which is exactly the trap that
led to the shared-file bug. If a user genuinely needs a custom
location they can construct their own `History` implementation
behind the same `History` port.

### Add a first-class `subsessionId` field to `EventMetadata`

Rejected. The existing `traceId` already serves that role: one per
`Runtime.start()` cycle, rotated by `ExecutionContext.reset()`. The
filter `inspect --trace <id>` is the consumer API. A new field would
duplicate `traceId` without adding semantic information.

## Revert

Reverting means:

- Restore `logsDir` to `RuntimePaths`, `Config`, `FilePathsOptions`,
  `FilePaths`, and `DefaultConfigService.internalPaths`.
- Restore `historyPath` to `Config` and re-add
  `DefaultConfigService.internalPaths.historyPath = paths.logsDir + '/history.jsonl'`.
- Restore `JsonlHistory` to its old `(logger, config, sessionId?, paths?)`
  signature and the `logsDir`-based path resolution.
- Restore `ExecutionContext.reset(config, sessionId?)` and
  regenerate the `sessionId` on each call.
- Restore the `console.log` in `SessionWire` to mention
  `logs/session_<id>/`.
- Update `inspect.ts` to look in `logs/session_<id>/metrics.jsonl`.
- Update `program.ts` help to mention `AGENT_RUNTIME_LOGS_DIR`.
- Revert the `MetricsCollector` option name and path expression.

Net effect: the shared `history.jsonl` bug returns, the
`metadata.sessionId` rotation returns, and the two-root design
returns. The user-facing symptoms come back.

## Changelog

- 2026-06-30: Initial draft and acceptance. Driven by user report
  that "many files in `sessions/`" and "one per subsession" indicated
  a layout problem; diagnosis showed the real on-disk mess was the
  shared `history.jsonl` plus the `sessionId` rotation in
  `ExecutionContext.reset()`.
