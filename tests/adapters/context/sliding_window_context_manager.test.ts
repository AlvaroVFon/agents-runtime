import { describe, it } from 'node:test'
import assert from 'node:assert'

import { SlidingWindowContextManager } from '@/adapters/context/sliding_window_context_manager.js'
import { Role, type Message } from '@/core/types/message.js'

describe('SlidingWindowContextManager', () => {
  const ctx = new SlidingWindowContextManager()

  it('returns empty for empty input', () => {
    const result = ctx.trim([], [], 100)
    assert.deepStrictEqual(result, { messages: [], tokens: [] })
  })

  it('throws when arrays have different lengths', () => {
    assert.throws(() => ctx.trim([{ role: Role.USER, content: 'hi' }], [], 100))
  })

  it('keeps all messages when everything fits', () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'be helpful' },
      { role: Role.USER, content: 'hello' },
    ]
    const result = ctx.trim(msgs, [5, 3], 100)
    assert.strictEqual(result.messages.length, 2)
    assert.deepStrictEqual(result.tokens, [5, 3])
  })

  it('preserves system messages and recent non-system', () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'you are a bot' },
      { role: Role.USER, content: 'a' },
      { role: Role.ASSISTANT, content: 'b' },
      { role: Role.USER, content: 'c' },
    ]
    const result = ctx.trim(msgs, [10, 5, 5, 5], 18)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.role, Role.SYSTEM)
    assert.strictEqual(result.messages[0]!.content, 'you are a bot')
    assert.strictEqual(result.messages[1]!.role, Role.USER)
    assert.strictEqual(result.messages[1]!.content, 'c')
    assert.deepStrictEqual(result.tokens, [10, 5])
  })

  it('removes oldest non-system messages first', () => {
    const msgs: Message[] = [
      { role: Role.USER, content: 'old1' },
      { role: Role.USER, content: 'old2' },
      { role: Role.USER, content: 'recent' },
    ]
    const result = ctx.trim(msgs, [5, 5, 5], 10)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.content, 'old2')
    assert.strictEqual(result.messages[1]!.content, 'recent')
    assert.deepStrictEqual(result.tokens, [5, 5])
  })

  it('trims system messages when they exceed maxTokens', () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'big instructions' },
      { role: Role.USER, content: 'hi' },
    ]
    const result = ctx.trim(msgs, [100, 5], 50)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, Role.USER)
  })

  it('returns system-only messages when no room for non-system', () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'instructions' },
      { role: Role.USER, content: 'hello' },
    ]
    const result = ctx.trim(msgs, [50, 50], 60)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, Role.SYSTEM)
  })
})
