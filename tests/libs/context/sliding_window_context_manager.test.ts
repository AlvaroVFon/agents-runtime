import { describe, it } from 'node:test'
import assert from 'node:assert'

import { SlidingWindowContextManager } from '@/libs/context/sliding_window_context_manager.js'
import type { Message } from '@/core/types/message.js'

describe('SlidingWindowContextManager', () => {
  const ctx = new SlidingWindowContextManager()

  it('returns empty for empty input', () => {
    const result = ctx.trim([], [], 100)
    assert.deepStrictEqual(result, { messages: [], tokens: [] })
  })

  it('throws when arrays have different lengths', () => {
    assert.throws(() => ctx.trim([{ role: 'user', content: 'hi' }], [], 100))
  })

  it('keeps all messages when everything fits', () => {
    const msgs: Message[] = [
      { role: 'system', content: 'be helpful' },
      { role: 'user', content: 'hello' },
    ]
    const result = ctx.trim(msgs, [5, 3], 100)
    assert.strictEqual(result.messages.length, 2)
    assert.deepStrictEqual(result.tokens, [5, 3])
  })

  it('preserves system messages and recent non-system', () => {
    const msgs: Message[] = [
      { role: 'system', content: 'you are a bot' },
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b' },
      { role: 'user', content: 'c' },
    ]
    const result = ctx.trim(msgs, [10, 5, 5, 5], 18)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.role, 'system')
    assert.strictEqual(result.messages[0]!.content, 'you are a bot')
    assert.strictEqual(result.messages[1]!.role, 'user')
    assert.strictEqual(result.messages[1]!.content, 'c')
    assert.deepStrictEqual(result.tokens, [10, 5])
  })

  it('removes oldest non-system messages first', () => {
    const msgs: Message[] = [
      { role: 'user', content: 'old1' },
      { role: 'user', content: 'old2' },
      { role: 'user', content: 'recent' },
    ]
    const result = ctx.trim(msgs, [5, 5, 5], 10)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.content, 'old2')
    assert.strictEqual(result.messages[1]!.content, 'recent')
    assert.deepStrictEqual(result.tokens, [5, 5])
  })

  it('trims system messages when they exceed maxTokens', () => {
    const msgs: Message[] = [
      { role: 'system', content: 'big instructions' },
      { role: 'user', content: 'hi' },
    ]
    const result = ctx.trim(msgs, [100, 5], 50)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, 'user')
  })

  it('returns system-only messages when no room for non-system', () => {
    const msgs: Message[] = [
      { role: 'system', content: 'instructions' },
      { role: 'user', content: 'hello' },
    ]
    const result = ctx.trim(msgs, [50, 50], 60)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, 'system')
  })
})
