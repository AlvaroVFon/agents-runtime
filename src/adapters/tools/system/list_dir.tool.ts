import fs from 'fs'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'

interface ListDirArgs {
  path: string
}

export class ListDirTool implements Tool<ListDirArgs> {
  readonly name = ToolName.LIST_DIR
  readonly description = ToolDescription.LIST_DIR
  readonly parameters: ToolParameters = {
    properties: {
      path: {
        type: 'string',
        description: 'Absolute path or path relative to the current working directory.',
      },
    },
    required: ['path'],
  }

  validate(args: Record<string, unknown>): ValidationResult<ListDirArgs> {
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    }
    return { ok: true, args: { path } }
  }

  safe(args: ListDirArgs): ValidationResult<ListDirArgs> {
    return { ok: true, args }
  }

  async execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult> {
    const result = this.validate(args)
    if (!result.ok) {
      return { toolCallId, output: `Error: ${result.error}` }
    }
    try {
      const files = await fs.promises.readdir(result.args.path)
      return { toolCallId, output: files.join('\n') }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
