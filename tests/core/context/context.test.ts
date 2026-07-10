import { describe, it } from 'node:test'
import assert from 'node:assert'

import { Context } from '@core/context/context.js'
import type { History } from '@core/history/history_interface.js'
import { SlidingWindowContextManager } from '@core/context/sliding_window_context_manager.js'
import { Role, type Message } from '@core/types/message_types.js'
import { makeEventBus } from '@/tests/helpers/index.js'

class InMemoryHistory implements History {
  readonly messages: Message[] = []
  readonly messageTokens: number[] = []

  get length(): number {
    return this.messages.length
  }

  add(message: Message, tokens?: number): void {
    const t = tokens ?? 0
    this.messages.push(message)
    this.messageTokens.push(t)
  }
}

describe('Context', () => {
  it('getWindow returns trimmed messages', async () => {
    const history = new InMemoryHistory()
    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.USER, content: 'b' }, 20)
    const ctx = new Context(history, new SlidingWindowContextManager(), makeEventBus())

    const window = await ctx.getWindow(25)

    assert.strictEqual(window.messages.length, 1)
    assert.strictEqual(window.messages[0]!.content, 'b')
  })

  it('getWindow returns all messages when under budget', async () => {
    const history = new InMemoryHistory()
    history.add({ role: Role.USER, content: 'a' }, 5)
    history.add({ role: Role.USER, content: 'b' }, 5)
    const ctx = new Context(history, new SlidingWindowContextManager(), makeEventBus())

    const window = await ctx.getWindow(100)

    assert.strictEqual(window.messages.length, 2)
  })
})
