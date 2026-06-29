import type { History } from '@/core/history/history.interface.js'
import type { ContextManager } from '@/core/context/context_manager.js'
import type { Message } from '@/core/types/message.types.js'

export class Context {
  constructor(
    public readonly history: History,
    public readonly contextManager: ContextManager,
  ) {}

  getWindow(maxTokens: number): { messages: Message[]; tokens: number[] } {
    return this.contextManager.trim(this.history.messages, this.history.messageTokens, maxTokens)
  }

  addAndWindow(
    msg: Message,
    tokens: number,
    maxTokens: number,
  ): { messages: Message[]; tokens: number[] } {
    this.history.add(msg, tokens)
    return this.getWindow(maxTokens)
  }
}
