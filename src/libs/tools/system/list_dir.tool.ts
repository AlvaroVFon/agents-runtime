import fs from 'fs'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'

interface ListDirArgs {
  path: string
}

export class ListDirTool implements Tool<ListDirArgs> {
  readonly name = 'list_dir'
  readonly description = 'Lists the contents of a directory on the local filesystem'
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
