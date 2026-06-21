import type { History } from '@/core/history/history.js'
import type { ContextManager } from '@/core/history/context_manager.js'
import type { Message } from '@/types/message.js'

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
