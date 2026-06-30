# CLI

Entry point for the `agent-runtime` command-line interface.
`src/index.ts` boots `CliProgram`, which builds a `commander` program
and registers every command under `commands/`.

## Commands

| Command      | Class              | Purpose                                             |
| ------------ | ------------------ | --------------------------------------------------- |
| `run`        | `RunCommand`       | Execute a one-shot task with a single agent.        |
| `pipeline`   | `PipelineCommand`  | Run the full plan → build → review pipeline.        |
| `inspect`    | `InspectCommand`   | Post-mortem: read events/metrics from a session.    |

`run` is the default command — `pnpm start` and `agent-runtime` (when
installed globally via `npm link` or as a dependency) both invoke it.

## Environment variables

| Variable                   | Default                          | Description                              |
| -------------------------- | -------------------------------- | ---------------------------------------- |
| `AGENT_NAME`               | `builder`                        | Default agent name                       |
| `AGENT_MODEL`              | —                                | Default model id                         |
| `TASK`                     | —                                | Default task description                 |
| `OLLAMA_HOST`              | `http://127.0.0.1:11434`         | Ollama endpoint                          |
| `OPENAI_API_KEY`           | —                                | OpenAI-compatible API key                |
| `OPENAI_BASE_URL`          | —                                | OpenAI-compatible base URL               |
| `OPENAI_MODEL`             | —                                | OpenAI model id                          |
| `AGENT_RUNTIME_HOME`       | auto (findUp)                    | Package root (override only if needed)   |
| `AGENT_RUNTIME_CONFIG`     | `<home>/config.json`             | Path to config JSON file                 |
| `AGENT_RUNTIME_SESSIONS_DIR` | `<home>/sessions`              | Override sessions directory              |

## Path resolution

The CLI is safe to launch from any directory. Identity, config, session,
and log paths are anchored to the _package_ (the `agent-runtime`
install), not to the cwd. The cwd is the _project target_ the agent
explores via `BashTool`, `GrepTool`, and friends. See `RuntimePaths` in
`docs/core/runtime_paths.md` and ADR-009.

## Adding a command

1. Create `src/app/cli/commands/<name>.ts` exporting a class with a
   `create(): Command` method (see `RunCommand` for the template).
2. Register it in `program.ts`:
   `this.program.addCommand(new MyCommand().create())`
3. Add a docstring and (if it consumes new env vars) extend the
   `ENV_HELP` block in `program.ts`.

`ResultFormatter` (in `formatters.ts`) produces the run header and
result output. New commands should reuse it for visual consistency.
