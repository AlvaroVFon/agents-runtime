import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { History } from '@/core/history/history.js'
import type { Message } from '@/types/message.js'

class InMemoryHistory implements History {
  readonly messages: Message[] = []
  totalTokens = 0

  get length(): number {
    return this.messages.length
  }

  add(message: Message, tokens?: number): void {
    this.messages.push(message)
    this.totalTokens += tokens ?? 0
  }

  clear(): void {
    this.messages.length = 0
    this.totalTokens = 0
  }
}

describe('History', () => {
  const msg: Message = { role: 'user', content: 'hello' }

  it('starts empty', () => {
    const history = new InMemoryHistory()
    assert.strictEqual(history.length, 0)
    assert.strictEqual(history.totalTokens, 0)
    assert.deepStrictEqual(history.messages, [])
  })

  it('adds a message and tracks tokens', () => {
    const history = new InMemoryHistory()
    history.add(msg, 42)
    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.totalTokens, 42)
    assert.strictEqual(history.messages[0], msg)
  })

  it('adds a message without tokens', () => {
    const history = new InMemoryHistory()
    history.add(msg)
    assert.strictEqual(history.totalTokens, 0)
  })

  it('accumulates multiple messages', () => {
    const history = new InMemoryHistory()
    history.add({ role: 'user', content: 'a' }, 10)
    history.add({ role: 'assistant', content: 'b' }, 20)
    assert.strictEqual(history.length, 2)
    assert.strictEqual(history.totalTokens, 30)
  })

  it('clear resets everything', () => {
    const history = new InMemoryHistory()
    history.add(msg, 10)
    history.add(msg, 20)
    history.clear()
    assert.strictEqual(history.length, 0)
    assert.strictEqual(history.totalTokens, 0)
    assert.deepStrictEqual(history.messages, [])
  })
})
