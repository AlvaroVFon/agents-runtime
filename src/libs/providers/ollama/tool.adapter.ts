import { randomUUID } from 'node:crypto'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolCall } from '@/core/tool/types.js'
import type { Tool as OllamaTool, ToolCall as OllamaToolCall } from 'ollama'

export class ToolAdapter {
  toOllama(tools: Tool[]): OllamaTool[] {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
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
