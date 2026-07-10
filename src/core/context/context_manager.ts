import type { Message } from '@core/types/message_types.js'

export interface ContextManager {
  trim(
    messages: readonly Message[],
    tokens: readonly number[],
    maxTokens: number,
  ): Promise<{ messages: Message[]; tokens: number[] }>
}
