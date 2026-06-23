import { randomUUID } from 'node:crypto'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolCall, ToolParam, ToolParameters } from '@/core/tool/types.js'
import type { Tool as OllamaTool, ToolCall as OllamaToolCall } from 'ollama'

type OllamaParamShape = {
  type?: string | string[]
  items?: unknown
  description?: string
  enum?: unknown[]
}

function toOllamaParameters(
  params: ToolParameters,
): NonNullable<OllamaTool['function']['parameters']> {
  const properties: Record<string, OllamaParamShape> = {}
  for (const [key, value] of Object.entries(params.properties)) {
    properties[key] = toOllamaParam(value)
  }
  return {
    type: 'object',
    properties,
    ...(params.required ? { required: params.required } : {}),
  } as unknown as NonNullable<OllamaTool['function']['parameters']>
}

function toOllamaParam(param: ToolParam): OllamaParamShape {
  const result: OllamaParamShape = { type: param.type }
  if (param.description !== undefined) result.description = param.description
  if (param.enum !== undefined) result.enum = param.enum
  if (param.default !== undefined) (result as Record<string, unknown>)['default'] = param.default
  if (param.type === 'object' && param.properties) {
    const nested: Record<string, OllamaParamShape> = {}
    for (const [key, value] of Object.entries(param.properties)) {
      nested[key] = toOllamaParam(value)
    }
    ;(result as Record<string, unknown>)['properties'] = nested
  }
  if (param.type === 'array' && param.items) {
    result.items = toOllamaParam(param.items)
  }
  return result
}

export class ToolAdapter {
  toOllama(tools: Tool[]): OllamaTool[] {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: toOllamaParameters(tool.parameters),
      },
    }))
  }

  toDomain(call: OllamaToolCall): ToolCall {
    return {
      id: `call_${randomUUID().slice(0, 8)}`,
      name: call.function.name,
      arguments: call.function.arguments as Record<string, unknown>,
    }
  }

  toDomainMany(calls: OllamaToolCall[]): ToolCall[] {
    return calls.map((call) => this.toDomain(call))
  }
}

export const toolAdapter = new ToolAdapter()
