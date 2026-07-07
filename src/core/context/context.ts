import type { History } from '@core/history/history_interface.js'
import type { ContextManager } from '@core/context/context_manager.js'
import type { Message } from '@core/types/message_types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import { EventType } from '@core/events/types.js'

export class Context {
  segmentStart: number = 0

  constructor(
    public readonly history: History,
    public readonly contextManager: ContextManager,
    private readonly eventBus: EventBus,
  ) {}

  getWindow(maxTokens: number): { messages: Message[]; tokens: number[] } {
    const msgs = this.history.messages.slice(this.segmentStart)
    const toks = this.history.messageTokens.slice(this.segmentStart)
    const beforeTokens = sum(toks)
    const result = this.contextManager.trim(msgs, toks, maxTokens)
    const afterTokens = sum(result.tokens)
    if (afterTokens < beforeTokens) {
      this.eventBus.emit(EventType.CONTEXT_TRIM, { beforeTokens, afterTokens })
    }
    return result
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

function sum(values: readonly number[]): number {
  let total = 0
  for (const v of values) total += v
  return total
}
