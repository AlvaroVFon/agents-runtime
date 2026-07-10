# App

**Application layer — user-facing interface that drives the core.**

Currently ships a single adapter: the **CLI**. Future interfaces (TUI,
REST API, webhook receiver) would live here as additional submodules.

## Structure

```
app/
  cli/          ← Commander-based CLI (entry point, commands, formatters)
```

## CLI

The CLI provides three commands:

| Command    | Purpose                                               |
| ---------- | ----------------------------------------------------- |
| `run`      | Execute a one-shot task with a single agent (default) |
| `pipeline` | Run the plan → build → review pipeline                |
| `inspect`  | Post-mortem session inspection (events, metrics)      |

See [`cli/README.md`](cli/README.md) for full CLI documentation,
environment variables, command signatures, and path resolution rules.

## Component docs

- [`docs/app/cli/inspect.command.md`](../../docs/app/cli/inspect.command.md) — inspect command deep-dive
