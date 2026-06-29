import { readFile } from 'node:fs/promises'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'
import { SENSITIVE_FILE_PATTERNS } from '@/core/tool/patterns.js'

interface ReadFileArgs {
  path: string
}

export class ReadFileTool implements Tool {
  readonly name = ToolName.READ_FILE
  readonly description = ToolDescription.READ_FILE
  readonly parameters: ToolParameters = {
    properties: {
      path: {
        type: 'string',
        description: 'Absolute path or path relative to the current working directory.',
      },
    },
    required: ['path'],
  }

  validate(args: Record<string, unknown>): ValidationResult<ReadFileArgs> {
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    }
    return { ok: true, args: { path } }
  }

  safe(args: ReadFileArgs): ValidationResult<ReadFileArgs> {
    for (const { regex, message } of SENSITIVE_FILE_PATTERNS) {
      if (regex.test(args.path)) {
        return { ok: false, error: message }
      }
    }
    return { ok: true, args }
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    const validation = this.validate(args)
    if (!validation.ok) {
      return { toolCallId, output: `Error: ${validation.error}` }
    }
    const safety = this.safe(validation.args)
    if (!safety.ok) {
      return { toolCallId, output: `Error: ${safety.error}` }
    }
    return this.run(safety.args, toolCallId, signal)
  }

  private async run(
    args: ReadFileArgs,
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
