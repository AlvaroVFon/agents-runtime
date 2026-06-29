# Shared Guardrail Patterns

Imports from `src/core/tool/patterns.ts` and which tools use them.

| Export                      | Type                 | Used by                         |
| --------------------------- | -------------------- | ------------------------------- |
| `DESTRUCTIVE_BASH_PATTERNS` | `GuardrailPattern[]` | `BashTool`                      |
| `BLOCKED_SYSTEM_PREFIXES`   | `string[]`           | `WriteFileTool`, `GrepTool`     |
| `SENSITIVE_FILE_PATTERNS`   | `GuardrailPattern[]` | `ReadFileTool`, `WriteFileTool` |
| `HIDDEN_DIRS`               | `string[]`           | `GrepTool`                      |

`GuardrailPattern` is `{ regex: RegExp; message: string }`. The message is what `safe()` returns as the `error` when the pattern matches.

Usage in a `safe()` implementation:

```ts
import { BLOCKED_SYSTEM_PREFIXES, SENSITIVE_FILE_PATTERNS } from '@/core/tool/patterns.js'

safe(args: WriteFileArgs): ValidationResult<WriteFileArgs> {
  for (const prefix of BLOCKED_SYSTEM_PREFIXES) {
    if (args.path.startsWith(prefix)) {
      return { ok: false, error: `Writing to system path '${args.path}' is blocked` }
    }
  }
  for (const { regex, message } of SENSITIVE_FILE_PATTERNS) {
    if (regex.test(args.path)) {
      return { ok: false, error: message }
    }
  }
  return { ok: true, args }
}
```
