import type { ToolParameters, ToolResult } from './types.js'

export interface Tool {
  readonly name: string
  readonly description: string
  readonly parameters: ToolParameters

  execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult>
}
