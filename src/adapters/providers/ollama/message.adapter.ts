import { Role, type Message } from '@/core/types/message.types.js'
import type { Message as OllamaMessage } from 'ollama'

export class MessageAdapter {
  private readonly converters: Record<Role, (msg: Message) => OllamaMessage> = {
    [Role.SYSTEM]: this.convertSystem,
    [Role.USER]: this.convertUser,
    [Role.ASSISTANT]: this.convertAssistant,
    [Role.TOOL]: this.convertTool,
  }

  toOllama(msg: Message): OllamaMessage {
    const convert = this.converters[msg.role]
    if (!convert) {
      throw new Error(`Unknown message role: ${msg.role}`)
    }
    return convert(msg)
  }

  toOllamaMany(messages: Message[]): OllamaMessage[] {
    return messages.map((msg) => this.toOllama(msg))
  }

  private convertSystem(msg: Message): OllamaMessage {
    return { role: Role.SYSTEM, content: msg.content }
  }

  private convertUser(msg: Message): OllamaMessage {
    return { role: Role.USER, content: msg.content }
  }

  private convertAssistant(msg: Message): OllamaMessage {
    const ollamaMsg: OllamaMessage = { role: Role.ASSISTANT, content: msg.content }
    if ('toolCalls' in msg && msg.toolCalls && msg.toolCalls.length > 0) {
      ollamaMsg.tool_calls = msg.toolCalls.map((tc) => ({
        function: {
          name: tc.name,
          arguments: tc.arguments as Record<string, unknown>,
        },
      }))
    }
    return ollamaMsg
  }

  private convertTool(msg: Message): OllamaMessage {
    return { role: Role.TOOL, content: msg.content }
  }
}

export const messageAdapter = new MessageAdapter()
