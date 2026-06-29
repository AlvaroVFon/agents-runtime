import { readFile } from 'node:fs/promises'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'

interface ExampleArgs {
  path: string
}

export class ExampleTool implements Tool {
  readonly name = ToolName.EXAMPLE
  readonly description = ToolDescription.EXAMPLE
  readonly parameters: ToolParameters = {
    properties: {
      path: {
        type: 'string',
        description: 'Absolute path or path relative to the current working directory.',
      },
    },
    required: ['path'],
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    const parsed = this.parse(args)
    if (!parsed.ok) return { toolCallId, output: `Error: ${parsed.error}` }
    const safe = this.safe(parsed.args)
    if (!safe.ok) return { toolCallId, output: `Error: ${safe.error}` }
    return this.run(safe.args, toolCallId, signal)
  }

  parse(args: Record<string, unknown>): ValidationResult<ExampleArgs> {
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    }
    return { ok: true, args: { path } }
  }

  safe(args: ExampleArgs): ValidationResult<ExampleArgs> {
    return { ok: true, args }
  }

  private async run(
    args: ExampleArgs,
    toolCallId: string,
    _signal?: AbortSignal,
  ): Promise<ToolResult> {
    try {
      const content = await readFile(args.path, 'utf-8')
      return { toolCallId, output: content }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
