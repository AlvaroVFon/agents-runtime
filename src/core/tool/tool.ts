import type { ToolParameters, ToolResult, ValidationResult } from './types.js'

export interface Tool<TArgs = unknown> {
  readonly name: string
  readonly description: string
  readonly parameters: ToolParameters

  validate(args: Record<string, unknown>): ValidationResult<TArgs>
  safe(args: TArgs): ValidationResult<TArgs>
  execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult>
}
