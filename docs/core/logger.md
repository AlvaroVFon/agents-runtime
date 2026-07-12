# Logger

**Responsibility**: Structured logger contract with leveled methods (`debug`, `info`, `warn`, `error`) and child-module scoping.

**Role in the system**: The `Logger` interface decouples log production from log destination. Components write structured logs without knowing whether output goes to console, JSONL files, or both. `Logger.child()` creates scoped loggers for submodules, keeping the log context clear.

**Implementations**:

- **ConsoleLogger** — writes to `console.*` with `[timestamp] [LEVEL] [module]` prefix. Accepts an optional `silent` flag (`new ConsoleLogger('module', true)`) that suppresses all output.
- **JsonlLogger** — writes JSON lines to a file. Accepts `silent?: boolean` in its options (`new JsonlLogger({ silent: true })`) that suppresses all writes.

**Dependencies**: None
