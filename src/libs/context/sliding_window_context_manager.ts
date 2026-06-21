import type { Message } from '@/core/types/message.js'
import type { ContextManager } from '@/core/context/context_manager.js'

export class SlidingWindowContextManager implements ContextManager {
  trim(
    messages: readonly Message[],
    tokens: readonly number[],
    maxTokens: number,
  ): { messages: Message[]; tokens: number[] } {
    if (messages.length === 0) return { messages: [], tokens: [] }
    if (tokens.length !== messages.length) {
      throw new Error('messages and tokens arrays must have the same length')
    }

    const system: { msg: Message; tokens: number }[] = []
    const nonSystem: { msg: Message; tokens: number }[] = []

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i]!
      if (msg.role === 'system') {
        system.push({ msg, tokens: tokens[i]! })
      } else {
        nonSystem.push({ msg, tokens: tokens[i]! })
      }
    }

    let used = 0
    const result: Message[] = []
    const resultTokens: number[] = []

    for (const entry of system) {
      if (used + entry.tokens <= maxTokens) {
        result.push(entry.msg)
        resultTokens.push(entry.tokens)
        used += entry.tokens
      }
    }

    const remaining = maxTokens - used
    let fitTokens = 0
    const fitNonSystem: typeof nonSystem = []

    for (let i = nonSystem.length - 1; i >= 0; i--) {
      const entry = nonSystem[i]!
      if (fitTokens + entry.tokens <= remaining) {
        fitNonSystem.unshift(entry)
        fitTokens += entry.tokens
      }
    }

    for (const entry of fitNonSystem) {
      result.push(entry.msg)
      resultTokens.push(entry.tokens)
    }

    return { messages: result, tokens: resultTokens }
  }
}
