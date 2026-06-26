export interface ToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
}

export interface ToolResult {
  toolCallId: string
  output: string
}

export type ToolParamType = 'string' | 'number' | 'boolean' | 'object' | 'array'

export interface ToolParam {
  type: ToolParamType
  description?: string
  enum?: (string | number)[]
  default?: unknown
  properties?: Record<string, ToolParam>
  items?: ToolParam
}

export interface ToolParameters {
  properties: Record<string, ToolParam>
  required?: string[]
}

export type ValidationResult<T> = { ok: true; args: T } | { ok: false; error: string }
