import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { History } from '@/core/history/history.interface.js'
import { Role, type Message } from '@/core/types/message.types.js'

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

describe('History', () => {
  const msg: Message = { role: Role.USER, content: 'hello' }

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
    assert.deepStrictEqual(history.messageTokens, [42])
  })

  it('adds a message without tokens', () => {
    const history = new InMemoryHistory()
    history.add(msg)
    assert.strictEqual(history.totalTokens, 0)
  })

  it('accumulates multiple messages', () => {
    const history = new InMemoryHistory()
    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'b' }, 20)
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
