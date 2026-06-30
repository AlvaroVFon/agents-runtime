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
  totalTokens = 0

  get length(): number {
    return this.messages.length
  }

  add(message: Message, tokens?: number): void {
    const t = tokens ?? 0
    this.messages.push(message)
    this.messageTokens.push(t)
    this.totalTokens += t
  }

  clear(): void {
    this.messages.length = 0
    this.messageTokens.length = 0
    this.totalTokens = 0
  }
}

describe('Context', () => {
  it('getWindow returns trimmed messages', () => {
    const history = new InMemoryHistory()
    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.USER, content: 'b' }, 20)
    const ctx = new Context(history, new SlidingWindowContextManager(), makeEventBus())

    const window = ctx.getWindow(25)

    assert.strictEqual(window.messages.length, 1)
    assert.strictEqual(window.messages[0]!.content, 'b')
  })

  it('getWindow returns all messages when under budget', () => {
    const history = new InMemoryHistory()
    history.add({ role: Role.USER, content: 'a' }, 5)
    history.add({ role: Role.USER, content: 'b' }, 5)
    const ctx = new Context(history, new SlidingWindowContextManager(), makeEventBus())

    const window = ctx.getWindow(100)

    assert.strictEqual(window.messages.length, 2)
  })

  it('addAndWindow adds and returns trimmed window', () => {
    const history = new InMemoryHistory()
    const ctx = new Context(history, new SlidingWindowContextManager(), makeEventBus())

    ctx.addAndWindow({ role: Role.USER, content: 'first' }, 50, 100)
    ctx.addAndWindow({ role: Role.USER, content: 'second' }, 60, 100)

    assert.strictEqual(history.length, 2)
    assert.strictEqual(ctx.getWindow(100).messages.length, 1)
    assert.strictEqual(ctx.getWindow(100).messages[0]!.content, 'second')
  })

  it('exposes history and contextManager', () => {
    const history = new InMemoryHistory()
    const cm = new SlidingWindowContextManager()
    const ctx = new Context(history, cm, makeEventBus())

    assert.strictEqual(ctx.history, history)
    assert.strictEqual(ctx.contextManager, cm)
  })
})
