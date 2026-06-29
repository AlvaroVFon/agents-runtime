import type { Message } from '@/core/types/message.types.js'

export interface History {
  readonly messages: readonly Message[]
  readonly messageTokens: readonly number[]
  readonly totalTokens: number
  readonly length: number

  add(message: Message, tokens?: number): void
  clear(): void
}
