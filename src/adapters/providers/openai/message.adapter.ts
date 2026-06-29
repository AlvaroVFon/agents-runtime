import OpenAI from 'openai'
import { Role, type Message } from '@/core/types/message.types.js'
import type { ToolCall } from '@/core/tool/types.js'

type SDKFunctionToolCall = OpenAI.Chat.Completions.ChatCompletionMessageFunctionToolCall

type SDKToolCall = OpenAI.Chat.Completions.ChatCompletionMessageToolCall

export type OpenAIChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam

export class MessageAdapter {
  private readonly converters: Record<Role, (msg: Message) => OpenAIChatMessage> = {
    [Role.SYSTEM]: (msg) => this.convertSystem(msg),
    [Role.USER]: (msg) => this.convertUser(msg),
    [Role.ASSISTANT]: (msg) => this.convertAssistant(msg),
    [Role.TOOL]: (msg) => this.convertTool(msg),
  }

  toOpenAI(msg: Message): OpenAIChatMessage {
    const convert = this.converters[msg.role]
    if (!convert) {
      throw new Error(`Unknown message role: ${msg.role}`)
    }
    return convert(msg)
  }

  toOpenAIMany(messages: Message[]): OpenAIChatMessage[] {
    return messages.map((msg) => this.toOpenAI(msg))
  }

  toDomainToolCall(raw: SDKFunctionToolCall): ToolCall {
    return {
      id: raw.id,
      name: raw.function.name,
      arguments: JSON.parse(raw.function.arguments) as Record<string, unknown>,
    }
  }

  toDomainToolCalls(raw: SDKToolCall[]): ToolCall[] {
    return raw
      .filter((tc): tc is SDKFunctionToolCall => tc.type === 'function')
      .map((tc) => this.toDomainToolCall(tc))
  }

  private convertSystem(msg: Message): OpenAIChatMessage {
    return { role: Role.SYSTEM, content: msg.content }
  }

  private convertUser(msg: Message): OpenAIChatMessage {
    return { role: Role.USER, content: msg.content }
  }

  private convertAssistant(msg: Message): OpenAIChatMessage {
    const result: Record<string, unknown> = {
      role: Role.ASSISTANT,
      content: msg.content,
    }
    if ('toolCalls' in msg && msg.toolCalls && msg.toolCalls.length > 0) {
      result.tool_calls = msg.toolCalls.map((tc) => ({
        id: tc.id,
        type: 'function',
        function: {
          name: tc.name,
          arguments: JSON.stringify(tc.arguments),
        },
      }))
    }
    return result as unknown as OpenAIChatMessage
  }

  private convertTool(msg: Message): OpenAIChatMessage {
    return {
      role: Role.TOOL,
      content: msg.content,
      tool_call_id: (msg as Message & { toolCallId: string }).toolCallId ?? '',
    }
  }
}

export const messageAdapter = new MessageAdapter()
