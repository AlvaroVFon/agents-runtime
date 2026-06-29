import type { Message } from '@/core/types/message.types.js'

export interface ContextManager {
  trim(
    messages: readonly Message[],
    tokens: readonly number[],
    maxTokens: number,
  ): { messages: Message[]; tokens: number[] }
}
