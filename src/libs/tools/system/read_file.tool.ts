import { readFile } from 'node:fs/promises'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult } from '@/core/tool/types.js'

export class ReadFileTool implements Tool {
  readonly name = 'read_file'
  readonly description =
    'Read the contents of a file at the given path and return them as a string.'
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
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { toolCallId, output: 'Error: "path" must be a non-empty string' }
    }

    try {
      const content = await readFile(path, 'utf-8')
      return { toolCallId, output: content }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
