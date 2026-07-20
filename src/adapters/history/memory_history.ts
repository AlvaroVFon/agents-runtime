import type { Message } from '@core/types/message_types.js'
import type { History } from '@core/history/history_interface.js'

export class MemoryHistory implements History {
  private readonly messages_: Message[] = []
  private readonly tokens_: number[] = []

  get messages(): readonly Message[] {
    return this.messages_
  }

  get messageTokens(): readonly number[] {
    return this.tokens_
  }

  get length(): number {
    return this.messages_.length
  }

  add(message: Message, tokens?: number): void {
    this.messages_.push(message)
    this.tokens_.push(tokens ?? 0)
  }
}
