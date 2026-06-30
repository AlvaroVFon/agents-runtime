# ADR-009: Runtime Home and Project Target — Separated Path Resolution

## Status

Accepted

## Context

The CLI is the only entry point and was designed to be run from inside the
package repo (`git clone && cd agent-runtime && pnpm start`). All filesystem
resources — config, identities, sessions, logs, the event store, the .env
file — were resolved relative to `process.cwd()`. This worked as long as the
user launched the CLI from the repo root, but it failed in three concrete
ways when the user launched the CLI from any other project directory:

1. **Silent identity loss.** `config.json`, `identities/`, and the `.env`
   file were looked up in the cwd. If the foreign project had none, the
   runtime swallowed the error and the agent started with no identities and
   no config — no warning, no failure.
2. **Foreign-project contamination.** `mkdirSync({ recursive: true })`
   inside the session and log adapters created `sessions/`, `logs/`, and
   `sessions/<id>/events.jsonl` _inside the foreign project_ the user was
   trying to inspect. A `logs/agent-runtime.jsonl` file with the package
   name hardcoded in `jsonl_logger.ts:35` was written to the foreign cwd.
3. **No mental model for "where do I run this."** The README explicitly
   prescribed `cd agent-runtime` before `pnpm start`. The strategy doc
   tracked library/SDK embeddability (STRATEGY §2.3) as an open gap with no
   concrete direction.

The runtime has two distinct spatial concerns that were collapsed onto a
single anchor (`cwd`):

- **Runtime home** — where the package code, identities, and config live.
  This is the _package_ the user installed; it should not move.
- **Project target** — what the agent actually explores. This is _the
  user's own code_; it changes per run.

Collapsing them meant the runtime could not tell the two apart, so it
could not protect the foreign project from contamination and could not
find its own assets when launched from outside.

## Decision

Introduce a `RuntimePaths` port and a `FilePaths` adapter. The port
exposes seven string properties — `runtimeHome`, `projectTarget`,
`configPath`, `identitiesDir`, `sessionsDir`, `logsDir`, `envFile` — and
is the only path-resolution surface the rest of the codebase consumes.

Resolution rules, in order of precedence:

1. **Constructor options** to `FilePaths({ runtimeHome, configPath, identitiesDir, sessionsDir, logsDir })`.
2. **Environment overrides** — `AGENT_RUNTIME_HOME`, `AGENT_RUNTIME_CONFIG`, `AGENT_RUNTIME_SESSIONS_DIR`, `AGENT_RUNTIME_LOGS_DIR`.
3. **Auto-detection** — `findUp` from `import.meta.dirname` of the adapter file, looking for the nearest `package.json` whose `name` matches `"agent-runtime"`. Works in both `tsx`-dev mode and `tsc`-built mode.
4. **XDG fallback** for `sessionsDir` and `logsDir` only, when the runtime-home-derived path is not writable: `~/.local/share/agent-runtime/`.

Key consequences of the design:

- **`projectTarget` is `process.cwd()`** and is not overridable. The agent always explores the directory the user launched it from. Tools that execute shell commands (`BashTool`, `GrepTool`) keep using `process.cwd()` and are not affected.
- **Internal-path fields on `Config`** (`identitiesDir`, `sessionsDir`, `historyPath`, `logsDir`) are computed from `RuntimePaths` and always win over `config.json` and env-var overrides. The user can no longer pin the identities directory from `config.json` — it is a package asset. `SESSIONS_DIR` and `HISTORY_PATH` env vars remain respected because logs are user-visible.
- **The `.env` file** is loaded from `<runtimeHome>/.env`, not from cwd.
- **`FileEventStore`** is constructed by the `Wire` with an absolute path under `paths.sessionsDir`. The adapter itself stays a thin wrapper that takes a path.
- **The `Wire` becomes the composition root** that owns the `FilePaths` instance and propagates it to every wire that needs it (`SessionWire`, `IdentitiesWire`, `HistoryWire`).

## Consequences

### Positive

- The CLI is now safe to launch from any directory. The package's own assets stay inside the package; the foreign project stays untouched.
- A new integration test (`tests/integration/cross_project.test.ts`) pins the contract: `chdir` to a tmpdir, instantiate `Wire`, assert that `runtimeHome` is the package repo and that the tmpdir stays empty.
- `Config` no longer carries cross-cutting path metadata that has to be reasoned about separately. The four internal-path fields are sourced from a single `RuntimePaths` instance.
- The path-resolution policy is centralized: only `FilePaths` knows about env vars, findUp, and the XDG fallback. Other adapters and wires ask for paths, never compute them.

### Negative

- **Breaking change in `DefaultConfigService` constructor signature**: now requires `RuntimePaths` as the first argument. All call sites were updated (18 tests + 1 production wire).
- **Breaking change in `IdentitiesWire`, `HistoryWire`, `SessionWire` constructors**: each gained a `RuntimePaths` second or third parameter. The two existing wire tests that exercised these directly were updated.
- **The user can no longer customize `identitiesDir` or `logsDir` from `config.json`**, only from env vars or `FilePaths` constructor options. This is intentional but worth flagging.
- **The runtime is no longer trivially "embeddable as a library"** — it now assumes it can find its own package root. STRATEGY §2.3 (library/SDK) remains an open gap; ADR-009 closes the _running from outside the repo_ problem, not the _importing as a library_ problem.

## Alternatives Considered

### `findUp` from `process.cwd()` looking for an `.agent-runtime/` marker

The runtime would walk up from the cwd until it found a directory containing
`.agent-runtime/`, and use that as the runtime home. This would let users
_install_ the runtime in a parent of multiple projects and have it auto-detect.

Rejected: it requires the user to create a marker file in a parent
directory, which is friction most users will not tolerate. Auto-detection
from the _package itself_ (the current decision) is friction-free.

### `AGENT_RUNTIME_HOME` env var only, no auto-detection

Force the user to export an env var in their shell profile to point to the
package install. Simple, explicit, no magic.

Rejected: it adds a per-shell setup step. The whole point of the change is
to make `pnpm start` (or a globally installed `agent-runtime` binary) work
without per-project configuration. Auto-detection with env-var override
gives the same explicitness as a last resort.

### Single `cwd` anchor, but document that it must be the package root

Keep the existing behavior and update the README to say "always run from
inside the repo, never from anywhere else."

Rejected: it preserves the silent-failure mode. The user already gets
confused when they run it from a project they want to explore; pushing
that confusion to "read the docs" is not a fix.

### `projectTarget` is overridable; the user passes `--project <path>`

The CLI takes a flag to point at the project the agent should explore.
This decouples the agent's target from the cwd completely.

Rejected for the current change: the user's mental model is "I `cd` into
a project and run the agent here." Coupling the project target to cwd
matches that mental model and is what every other developer tool does.
A `--project` flag can be added later if needed; it does not have to be
decided now.

## Revert

Reverting means:

- Remove `src/core/paths/runtime_paths_interface.ts` and `src/adapters/paths/file_paths.ts`.
- Revert `DefaultConfigService` to the previous `(overrides, configPath?)` signature and restore the hardcoded `sessionsDir: 'sessions'`, `identitiesDir: 'identities'`, `historyPath: 'logs/history.jsonl'` defaults.
- Revert `IdentitiesWire`, `HistoryWire`, `SessionWire` constructors to their 1- and 2-argument forms.
- Revert `loadEnvFile()` to call `process.loadEnvFile()` with no argument.
- Revert the path-precedence change in `DefaultConfigService.resolve` (paths no longer override `fromFile`).
- Delete `tests/core/paths/`, `tests/adapters/paths/`, and `tests/integration/cross_project.test.ts`.
- Restore `config.json` and `config.example.json` to include `sessionsDir: "sessions"`.

Net effect: the CLI goes back to requiring `cd agent-runtime` before
launch, and silently contaminates whatever directory it is launched from.
This is the pre-ADR-009 state. No data loss, no migration needed; the
runtime is single-user and there is no persisted state outside the
package.

## Changelog

- 2026-06-30: Initial draft and acceptance. Driven by user request to make
  the CLI safe to run from any project directory while keeping identities
  and config internal to the package.
