# Logger

**Responsibility**: Structured logger contract with leveled methods (`debug`, `info`, `warn`, `error`) and child-module scoping.

**Role in the system**: The `Logger` interface decouples log production from log destination. Components write structured logs without knowing whether output goes to console, JSONL files, or both. `Logger.child()` creates scoped loggers for submodules, keeping the log context clear.

**Implementations**:

- **ConsoleLogger** — writes to `console.*` with `[timestamp] [LEVEL] [module]` prefix. Accepts an optional `silent` flag (`new ConsoleLogger('module', true)`) that suppresses all output.
- **JsonlLogger** — writes JSON lines to a file. Accepts `silent?: boolean` in its options (`new JsonlLogger({ silent: true })`) that suppresses all writes.

**Dependencies**: None

## Color

`ConsoleLogger` accepts an optional third constructor argument, a `Colorizer` that wraps the timestamp / level / module segments in ANSI escape codes:

```
new ConsoleLogger('module', false, customColorizer)
```

When omitted, the colorizer defaults to `AutoColorizer.resolve()`, which is purely env-driven and reads (first match wins):

1. `AutoColorizer.resolve({ force: true })` → on
2. `AutoColorizer.resolve({ force: false })` → off
3. `process.env.NO_COLOR` set (any value) → off (per <https://no-color.org>)
4. `process.env.FORCE_COLOR` set (any value) → on
5. `process.env.CI === 'true'` → off
6. `process.env.NODE_ENV === 'test'` → off
7. `process.stdout.isTTY === true` → on
8. else → off

`child(module)` propagates the same `Colorizer` reference, so a child loggers colorization matches the parents.

**Windows support**: Windows 10 or later is required for ANSI color. Pre-10 legacy consoles (`cmd.exe` without VT processing) are out of scope; ANSI escapes will render as garbage. `JsonlLogger` is never affected by color and never emits `U+001B`.
