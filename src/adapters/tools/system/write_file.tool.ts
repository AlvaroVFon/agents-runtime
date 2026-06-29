import fs from 'fs'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'
import { BLOCKED_SYSTEM_PREFIXES, SENSITIVE_FILE_PATTERNS } from '@/core/tool/patterns.js'

interface WriteFileArgs {
  path: string
  content: string
}

export class WriteFileTool implements Tool {
  readonly name = ToolName.WRITE_FILE
  readonly description = ToolDescription.WRITE_FILE
  readonly parameters: ToolParameters = {
    properties: {
      path: {
        type: 'string',
        description: 'Absolute path or path relative to the current working directory.',
      },
      content: {
        type: 'string',
        description: 'Content to write to the file.',
      },
    },
    required: ['path', 'content'],
  }

  validate(args: Record<string, unknown>): ValidationResult<WriteFileArgs> {
    const path = args['path']
    if (typeof path !== 'string' || path.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    }
    const content = args['content']
    if (typeof content !== 'string') {
      return { ok: false, error: '"content" must be a string' }
    }
    return { ok: true, args: { path, content } }
  }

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
    args: WriteFileArgs,
    toolCallId: string,
    _signal?: AbortSignal,
  ): Promise<ToolResult> {
    try {
      await fs.promises.writeFile(args.path, args.content, 'utf-8')
      return { toolCallId, output: `Successfully wrote to file: ${args.path}` }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
