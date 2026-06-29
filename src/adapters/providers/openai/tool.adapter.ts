import OpenAI from 'openai'
import type { Tool } from '@/core/tool/tool.interface.js'
import type { ToolCall, ToolParam, ToolParameters } from '@/core/tool/types.js'

type SDKFunctionTool = OpenAI.Chat.Completions.ChatCompletionFunctionTool
type SDKFunctionToolCall = OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall
type SDKToolCall = OpenAI.Chat.Completions.ChatCompletionMessageToolCall
type SDKDeltaToolCall = OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta.ToolCall

export class ToolAdapter {
  toSDK(tools: Tool[]): SDKFunctionTool[] {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: this.buildParameters(tool.parameters),
      },
    }))
  }

  toDomain(raw: SDKFunctionToolCall): ToolCall {
    return {
      id: raw.id,
      name: raw.function.name,
      arguments: JSON.parse(raw.function.arguments) as Record<string, unknown>,
    }
  }

  toDomainMany(raw: SDKToolCall[]): ToolCall[] {
    return raw
      .filter((tc): tc is SDKFunctionToolCall => tc.type === 'function')
      .map((tc) => this.toDomain(tc))
  }

  toDomainFromDelta(raw: SDKDeltaToolCall[]): ToolCall[] {
    const result: ToolCall[] = []
    for (const tc of raw) {
      if (tc.type !== 'function') continue
      result.push({
        id: tc.id ?? `call_${Date.now()}`,
        name: tc.function?.name ?? '',
        arguments: tc.function?.arguments
          ? (JSON.parse(tc.function.arguments) as Record<string, unknown>)
          : {},
      })
    }
    return result
  }

  private buildParameters(params: ToolParameters): Record<string, unknown> {
    const result: Record<string, unknown> = {
      type: 'object',
      properties: this.buildProperties(params.properties),
    }
    if (params.required) result.required = params.required
    return result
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
