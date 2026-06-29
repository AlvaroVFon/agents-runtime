import { randomUUID } from 'node:crypto'
import type { Tool } from '@/core/tool/tool.interface.js'
import type { ToolCall, ToolParam, ToolParameters } from '@/core/tool/types.js'
import type { Tool as OllamaTool, ToolCall as OllamaToolCall } from 'ollama'

export class ToolAdapter {
  toOllama(tools: Tool[]): OllamaTool[] {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: this.buildParameters(tool.parameters),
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

  private buildParameters(
    params: ToolParameters,
  ): NonNullable<OllamaTool['function']['parameters']> {
    const result: Record<string, unknown> = {
      type: 'object',
      properties: this.buildProperties(params.properties),
    }
    if (params.required) result.required = params.required
    return result as unknown as NonNullable<OllamaTool['function']['parameters']>
  }

  private buildProperties(properties: Record<string, ToolParam>): Record<string, unknown> {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(properties)) {
      result[key] = this.buildParam(value)
    }
    return result
  }

  private buildParam(param: ToolParam): Record<string, unknown> {
    const result: Record<string, unknown> = { type: param.type }
    if (param.description !== undefined) result.description = param.description
    if (param.enum !== undefined) result.enum = param.enum
    if (param.default !== undefined) result.default = param.default
    if (param.type === 'object' && param.properties) {
      result.properties = this.buildProperties(param.properties)
    }
    if (param.type === 'array' && param.items) {
      result.items = this.buildParam(param.items)
    }
    return result
  }
}

export const toolAdapter = new ToolAdapter()
