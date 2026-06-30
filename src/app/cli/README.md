# CLI

Entry point for the `agent-runtime` command-line interface. Wired by `src/index.ts`
through `CliProgram`, which builds a `commander` program and registers every
command under `commands/`.

## Commands

| Command    | Class             | Purpose                                      |
| ---------- | ----------------- | -------------------------------------------- |
| `run`      | `RunCommand`      | Execute a one-shot task with a single agent. |
| `pipeline` | `PipelineCommand` | Run the full plan → build → review pipeline. |

`run` is the default command — `pnpm start` and `agent-runtime` (when
installed globally) both invoke it.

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
