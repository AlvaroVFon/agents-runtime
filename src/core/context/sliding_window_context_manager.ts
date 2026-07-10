import { Role, type Message } from '@core/types/message_types.js'
import type { ContextManager } from '@core/context/context_manager.js'

type Entry = { msg: Message; tokens: number }

export class SlidingWindowContextManager implements ContextManager {
  async trim(
    messages: readonly Message[],
    tokens: readonly number[],
    maxTokens: number,
  ): Promise<{ messages: Message[]; tokens: number[] }> {
    if (messages.length === 0) return { messages: [], tokens: [] }
    if (tokens.length !== messages.length) {
      throw new Error('messages and tokens arrays must have the same length')
    }

    const { system, rest } = this.partitionByRole(messages, tokens)
    const keptSystem = this.keepWithinBudget(system, maxTokens)
    const remaining = maxTokens - totalTokens(keptSystem)
    const keptRest = this.keepMostRecentWithinBudget(rest, remaining)

    const kept = [...keptSystem, ...keptRest]
    return {
      messages: kept.map((e) => e.msg),
      tokens: kept.map((e) => e.tokens),
    }
  }

  private partitionByRole(
    messages: readonly Message[],
    tokens: readonly number[],
  ): { system: Entry[]; rest: Entry[] } {
    const system: Entry[] = []
    const rest: Entry[] = []
    for (let i = 0; i < messages.length; i++) {
      const entry: Entry = { msg: messages[i]!, tokens: tokens[i]! }
      if (entry.msg.role === 'system') {
        system.push(entry)
      } else {
        rest.push(entry)
      }
    }
    return { system, rest }
  }

  private keepWithinBudget(entries: readonly Entry[], budget: number): Entry[] {
    const kept: Entry[] = []
    let used = 0
    for (const entry of entries) {
      if (used + entry.tokens <= budget) {
        kept.push(entry)
        used += entry.tokens
      }
    }
    return kept
  }

  private keepMostRecentWithinBudget(entries: readonly Entry[], budget: number): Entry[] {
    const candidates: Entry[] = []
    let used = 0
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i]!
      if (used + entry.tokens <= budget) {
        candidates.push(entry)
        used += entry.tokens
      }
    }
    return this.removeOrphanedToolMessages(candidates.reverse())
  }

  private removeOrphanedToolMessages(entries: Entry[]): Entry[] {
    const toolCallIds = new Set<string>()
    for (const { msg } of entries) {
      if (msg.role === Role.ASSISTANT && msg.toolCalls) {
        for (const tc of msg.toolCalls) {
          toolCallIds.add(tc.id)
        }
      }
    }

    return entries.filter(({ msg }) => {
      if (msg.role === Role.TOOL && msg.toolCallId) {
        return toolCallIds.has(msg.toolCallId)
      }
      return true
    })
  }
}

function totalTokens(entries: readonly Entry[]): number {
  let total = 0
  for (const e of entries) total += e.tokens
  return total
}
