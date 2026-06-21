import type { ToolResult } from '@/core/tool/types.js'

export abstract class Tool {
  abstract readonly name: string
  abstract readonly description: string
  abstract readonly parameters: Record<string, unknown>

  abstract execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult>
}
