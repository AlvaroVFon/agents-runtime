---
name: tool-pattern
description: Use when creating, modifying, or reviewing a tool. Covers the Tool contract, ToolParameters types, ToolRegistry injection flow, error handling convention, and tests.
---

# Tool Pattern

## Architecture

```
src/core/tool/
  tool.ts                 # Tool interface
  types.ts                # ToolCall, ToolResult, ToolParam, ToolParameters, ToolParamType
  tool_registry.ts        # ToolRegistry (register / get / getAll)

src/libs/tools/<category>/
  <snake_case>.tool.ts    # Tool implementations

tests/libs/tools/<category>/
  <snake_case>.tool.test.ts
```

Tools are **provider-agnostic**: a `Tool` class is registered once in a `ToolRegistry` and reused across providers. Each provider translates the `Tool` to its wire format through its own `ToolAdapter` (see `provider-pattern`).

## The Tool contract

```ts
// src/core/tool/tool.ts
export interface Tool {
  readonly name: string
  readonly description: string
  readonly parameters: ToolParameters
  execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult>
}
```

`ToolResult.output` is **always a `string`** — serialize structured data with `JSON.stringify` before returning.

### ToolParamType reference

| `type`     | Extra fields          | Notes                                             |
| ---------- | --------------------- | ------------------------------------------------- |
| `string`   | `enum`, `default`     | Use `enum` for closed sets (e.g. `"read" \| "write"`) |
| `number`   | `enum`, `default`     | `enum` accepts `(string \| number)[]`             |
| `boolean`  | `default`             |                                                   |
| `object`   | `properties`          | Recursive — `properties` is `Record<string, ToolParam>` |
| `array`    | `items`               | `items` is a single `ToolParam` describing element shape |

All params accept an optional `description` — always set it; the LLM uses it to decide which tool to call and how to fill it.

`ToolParameters.required` is optional. Include only the keys that must be present; everything else is treated as optional by the model.

## File naming and location

- Path: `src/libs/tools/<category>/<snake_case>.tool.ts`
- Class: `PascalCaseTool` and `implements Tool`
- All three metadata fields are `readonly`
- Imports use `@/core/...` with the `.js` extension and `import type` for type-only imports
- No comments

```ts
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult } from '@/core/tool/types.js'

export class ExampleTool implements Tool {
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

  async execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult> {
    // ...
  }
}
```

## Implementing a tool — rules

### 1. Validate args, never throw

Every arg check returns a `ToolResult` with an `Error:` string. `execute` must not throw under any circumstance — the LLM consumes `output` as text and re-runs on errors, it does not catch exceptions.

```ts
const path = args['path']
if (typeof path !== 'string' || path.length === 0) {
  return { toolCallId, output: 'Error: "path" must be a non-empty string' }
}
```

### 2. Wrap real exceptions as Error strings

Filesystem, network, or parsing failures are caught and converted to plain text in `output`:

```ts
try {
  const content = await readFile(path, 'utf-8')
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

If a tool needs to signal something more structured than a string, return it as JSON inside `output` and document the shape.

## Testing

Mirror the source path under `tests/`. Use `node:test` + `node:assert` — no third-party test frameworks.

```ts
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'

import { ExampleTool } from '@/libs/tools/<category>/example.tool.js'
```

A complete test covers four things:

1. **Metadata** — assert `name`, non-empty `description`, and the `parameters` shape.
2. **Happy path** — call `execute` with valid args, assert on `output` and that `toolCallId` is echoed back.
3. **Argument validation** — one `it` per validation rule (missing arg, wrong type, empty string, etc.).
4. **Real error path** — for filesystem tools, exercise the actual failure (e.g. file does not exist) and assert the `Error: ...` prefix plus the underlying message (e.g. `ENOENT`). For network tools, point at a non-routable address.

Use `mock.method()` from `node:test` only when you need to spy on injected dependencies. Pure tools like `read_file` do not need it.

## Example

Canonical reference: `src/libs/tools/system/read_file.tool.ts` and its test at `tests/libs/tools/system/read_file.tool.test.ts`. Together they exemplify the full pattern: `implements Tool`, manual arg validation, `Error: ...` strings on failure, `toolCallId` echoed back, and a test suite covering metadata, happy path, every validation case, and the real `ENOENT` failure.
