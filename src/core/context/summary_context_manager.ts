import { Role, type Message } from '@core/types/message_types.js'
import type { ContextManager } from '@core/context/context_manager.js'
import type { Model } from '@core/model/model_interface.js'

const SUMMARISE_PROMPT =
  'Summarise the following conversation history concisely. Preserve key facts, decisions, and instructions. Omit low-value acknowledgements and greetings.'

export class SummaryContextManager implements ContextManager {
  constructor(
    private readonly fallback: ContextManager,
    private readonly model: Model,
    private readonly threshold: number = 0.8,
    private readonly keepRecent: number = 4,
  ) {}

  async trim(
    messages: readonly Message[],
    tokens: readonly number[],
    maxTokens: number,
  ): Promise<{ messages: Message[]; tokens: number[] }> {
    const total = this.sum(tokens)

    if (total <= maxTokens * this.threshold || messages.length === 0) {
      return this.fallback.trim(messages, tokens, maxTokens)
    }

    const systemMessages: Message[] = []
    const historyMessages: { msg: Message; tokens: number }[] = []

    for (const [i, msg] of messages.entries()) {
      if (msg.role === Role.SYSTEM) {
        systemMessages.push(msg)
      } else {
        historyMessages.push({ msg, tokens: tokens[i]! })
      }
    }

    if (historyMessages.length <= this.keepRecent) {
      return this.fallback.trim(messages, tokens, maxTokens)
    }

    const summarizable = historyMessages.slice(0, -this.keepRecent)
    const recentEntries = historyMessages.slice(-this.keepRecent)

    const content = summarizable
      .map((e) => {
        const role =
          e.msg.role === Role.ASSISTANT ? 'assistant' : e.msg.role === Role.TOOL ? 'tool' : 'user'
        return `[${role}]\n${e.msg.content}`
      })
      .join('\n\n')

    const summaryPrompt: Message[] = [
      { role: Role.SYSTEM, content: SUMMARISE_PROMPT },
      { role: Role.USER, content },
    ]

    const response = await this.model.chat(summaryPrompt)
    const summary =
      typeof response.content === 'string' ? response.content : JSON.stringify(response.content)

    const summaryMsg: Message = {
      role: Role.SYSTEM,
      content: `Summary of earlier conversation:\n${summary}`,
    }

    const mergedMessages = [...systemMessages, summaryMsg, ...recentEntries.map((e) => e.msg)]
    const mergedTokens: number[] = [
      ...Array(systemMessages.length).fill(0),
      0,
      ...recentEntries.map((e) => e.tokens),
    ]

    return this.fallback.trim(mergedMessages, mergedTokens, maxTokens)
  }

  private sum(values: readonly number[]): number {
    let total = 0
    for (const v of values) total += v
    return total
  }
}
