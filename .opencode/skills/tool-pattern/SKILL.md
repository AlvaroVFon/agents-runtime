---
name: tool-pattern
description: Use when creating, modifying, or reviewing a tool. Covers the Tool contract, validate() pattern, ToolParameters types, ToolRegistry injection flow, error handling convention, and tests.
---

# Tool Pattern

## Architecture

```
src/core/tool/
  tool.ts                 # Tool interface (with validate + execute)
  types.ts                # ToolCall, ToolResult, ToolParam, ToolParameters, ToolParamType, ValidationResult
  tool_registry.ts        # ToolRegistry (register / get / getAll)

src/adapters/tools/<category>/
  <snake_case>.tool.ts    # Tool implementations

tests/adapters/tools/<category>/
  <snake_case>.tool.test.ts
```

Tools are **provider-agnostic**: a `Tool` class is registered once in a `ToolRegistry` and reused across providers. Each provider translates the `Tool` to its wire format through its own `ToolAdapter` (see `provider-pattern`).

## The Tool contract

```ts
// src/core/tool/tool.ts
export interface Tool<TArgs = Record<string, unknown>> {
  readonly name: string
  readonly description: string
  readonly parameters: ToolParameters

  validate(args: Record<string, unknown>): ValidationResult<TArgs>
  execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult>
}

// src/core/tool/types.ts
export type ValidationResult<T> = { ok: true; args: T } | { ok: false; error: string }
```

- The generic `TArgs` flows only from `validate`. `execute` keeps `Record<string, unknown>` because the LLM is the source of args and may send anything.
- `validate` is the gate: it normalizes input (applies defaults) and returns either typed args or an error string.
- `ToolResult.output` is **always a `string`** — serialize structured data with `JSON.stringify` before returning.

### ToolParamType reference

| `type`    | Extra fields      | Notes                                                    |
| --------- | ----------------- | -------------------------------------------------------- |
| `string`  | `enum`, `default` | Use `enum` for closed sets (e.g. `"read" \| "write"`)    |
| `number`  | `enum`, `default` | `enum` accepts `(string \| number)[]`                    |
| `boolean` | `default`         |                                                          |
| `object`  | `properties`      | Recursive — `properties` is `Record<string, ToolParam>`  |
| `array`   | `items`           | `items` is a single `ToolParam` describing element shape |

All params accept an optional `description` — always set it; the LLM uses it to decide which tool to call and how to fill it.

`ToolParameters.required` is optional. Include only the keys that must be present; everything else is treated as optional by the model.

## File naming and location

- Path: `src/adapters/tools/<category>/<snake_case>.tool.ts`
- Class: `PascalCaseTool` and `implements Tool<XxxArgs>`
- Typed args interface: `XxxArgs` defined above the class, scoped to the file
- All three metadata fields are `readonly`
- Imports use `@/core/...` with the `.js` extension and `import type` for type-only imports
- No comments

```ts
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'

interface ExampleArgs {
  path: string
}

export class ExampleTool implements Tool<ExampleArgs> {
  readonly name = 'example'
  readonly description = 'Short, action-oriented description. What it does and when to use it.'
  readonly parameters: ToolParameters = {
    properties: {
      path: {
        type: 'string',
        description: 'Absolute path or path relative to the current working directory.',
      },
    },
    required: ['path'],
  }

  validate(args: Record<string, unknown>): ValidationResult<ExampleArgs> {
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    }
    return { ok: true, args: { path } }
  }

  async execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult> {
    const result = this.validate(args)
    if (!result.ok) {
      return { toolCallId, output: `Error: ${result.error}` }
    }
    // ... use result.args.path with full type safety
  }
}
```

## Implementing a tool — rules

### 1. Validate in `validate()`, never throw

`validate` returns a `ValidationResult<TArgs>`. It does not throw — consistent with the "tools no lanzan" rule applied to validation. `execute` calls `validate` first and bails on failure.

```ts
const result = this.validate(args)
if (!result.ok) {
  return { toolCallId, output: `Error: ${result.error}` }
}
```

`validate` also **normalizes defaults** for optional args. If `cwd` is optional with a default, `validate` applies the default so `execute` works with already-typed values:

```ts
const cwdRaw = args['cwd']
const cwd = cwdRaw === undefined ? process.cwd() : cwdRaw
```

### 2. Wrap real exceptions as Error strings

Filesystem, network, or parsing failures are caught in `execute` and converted to plain text in `output`:

```ts
try {
  const content = await readFile(result.args.path, 'utf-8')
  return { toolCallId, output: content }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err)
  return { toolCallId, output: `Error: ${message}` }
}
```

### 3. Always echo the `toolCallId`

Whatever the provider passes in, the same id goes back on the `ToolResult`. The provider uses it to correlate results with the originating call.

### 4. Serialize non-string output

`output` is typed as `string`. If the tool returns structured data, use `JSON.stringify` and document the shape in the tool description so the LLM can parse it back.

## Registration and flow

Tools are **not** instantiated inside a provider. The flow is:

```
ToolRegistry (injected)
   |
   v
Provider  ────  getAll()  ────>  Model
                                      |
                                      v
                              ToolAdapter (per provider)
                                      |
                                      v
                              wire format (Ollama, etc.)
```

- `ToolRegistry` (`src/core/tool/tool_registry.ts`) — `register`, `get`, `getAll`. Throws on duplicate names or unknown lookups.
- `Provider` exposes `toolRegistry: ToolRegistry` via constructor injection.
- `Provider.getModel()` passes `this.toolRegistry.getAll()` into the `Model`.
- The `Model` feeds the tools to the provider's `ToolAdapter`, which maps the domain `Tool` to the wire format (see `provider-pattern`).

Concrete wiring lives in the composition root (e.g. `src/wire/wire.ts`) and is not part of this pattern.

## Error handling convention

Tools return errors as **strings**, not exceptions. Rationale:

- The LLM is the consumer. It reads `output` as text and re-runs with corrected args when it sees an error message.
- The provider loop awaits `execute` and forwards whatever it returns — there is no exception contract to maintain.
- `Error: <message>` is the canonical prefix. It is greppable, easy to assert on, and keeps the contract uniform across tools.
- The same rule applies to `validate`: it returns `{ ok: false, error }`, never throws. `execute` wraps the error with the `Error: ` prefix.

If a tool needs to signal something more structured than a string, return it as JSON inside `output` and document the shape.

## Testing

Mirror the source path under `tests/`. Use `node:test` + `node:assert` — no third-party test frameworks.

```ts
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'

import { ExampleTool } from '@/adapters/tools/<category>/example.tool.js'
```

Structure the suite as three nested `describe` blocks under the tool name:

```ts
describe('ExampleTool', () => {
  // shared setup (beforeEach, afterEach, const tool = new ...)

  describe('metadata', () => { it('exposes name, description, and parameters', ...) })
  describe('validate', () => {
    it('returns ok with typed args when ...', ...)
    it('returns error when ...', ...)
    // one it per validation rule
  })
  describe('execute', () => {
    it('happy path', ...)
    it('returns Error: ... on real failure', ...)
  })
})
```

Coverage requirements:

1. **Metadata** — assert `name`, non-empty `description`, and the `parameters` shape.
2. **`validate`** — one `it` per validation rule (missing arg, wrong type, empty string, etc.). Assert on `result.ok` and (when ok) on the typed `result.args`; assert on `result.error` when not ok. Test that defaults are applied for optional args.
3. **Happy path** — call `execute` with valid args, assert on `output` and that `toolCallId` is echoed back.
4. **Real error path** — for filesystem tools, exercise the actual failure (e.g. file does not exist) and assert the `Error: ...` prefix plus the underlying message (e.g. `ENOENT`). For network tools, point at a non-routable address.

Use `mock.method()` from `node:test` only when you need to spy on injected dependencies. Pure tools like `read_file` do not need it.

## Example

Canonical reference: `src/adapters/tools/system/read_file.tool.ts` and its test at `tests/adapters/tools/system/read_file.tool.test.ts`. Together they exemplify the full pattern: `implements Tool<XxxArgs>`, dedicated `validate()` method that returns `ValidationResult` and normalizes args, `execute()` that delegates to `validate` then runs, `Error: ...` strings on failure, `toolCallId` echoed back, and a test suite with `metadata` / `validate` / `execute` describe blocks.
