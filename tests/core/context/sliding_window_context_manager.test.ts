import { describe, it } from 'node:test'
import assert from 'node:assert'

import { SlidingWindowContextManager } from '@core/context/sliding_window_context_manager.js'
import { Role, type Message } from '@core/types/message_types.js'
import type { ToolCall } from '@core/tool/types.js'

describe('SlidingWindowContextManager', () => {
  const ctx = new SlidingWindowContextManager()

  it('returns empty for empty input', async () => {
    const result = await ctx.trim([], [], 100)
    assert.deepStrictEqual(result, { messages: [], tokens: [] })
  })

  it('throws when arrays have different lengths', async () => {
    await assert.rejects(async () => await ctx.trim([{ role: Role.USER, content: 'hi' }], [], 100))
  })

  it('keeps all messages when everything fits', async () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'be helpful' },
      { role: Role.USER, content: 'hello' },
    ]
    const result = await ctx.trim(msgs, [5, 3], 100)
    assert.strictEqual(result.messages.length, 2)
    assert.deepStrictEqual(result.tokens, [5, 3])
  })

  it('preserves system messages and recent non-system', async () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'you are a bot' },
      { role: Role.USER, content: 'a' },
      { role: Role.ASSISTANT, content: 'b' },
      { role: Role.USER, content: 'c' },
    ]
    const result = await ctx.trim(msgs, [10, 5, 5, 5], 18)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.role, Role.SYSTEM)
    assert.strictEqual(result.messages[0]!.content, 'you are a bot')
    assert.strictEqual(result.messages[1]!.role, Role.USER)
    assert.strictEqual(result.messages[1]!.content, 'c')
    assert.deepStrictEqual(result.tokens, [10, 5])
  })

  it('removes oldest non-system messages first', async () => {
    const msgs: Message[] = [
      { role: Role.USER, content: 'old1' },
      { role: Role.USER, content: 'old2' },
      { role: Role.USER, content: 'recent' },
    ]
    const result = await ctx.trim(msgs, [5, 5, 5], 10)

    assert.strictEqual(result.messages.length, 2)
    assert.strictEqual(result.messages[0]!.content, 'old2')
    assert.strictEqual(result.messages[1]!.content, 'recent')
    assert.deepStrictEqual(result.tokens, [5, 5])
  })

  it('trims system messages when they exceed maxTokens', async () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'big instructions' },
      { role: Role.USER, content: 'hi' },
    ]
    const result = await ctx.trim(msgs, [100, 5], 50)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, Role.USER)
  })

  it('returns system-only messages when no room for non-system', async () => {
    const msgs: Message[] = [
      { role: Role.SYSTEM, content: 'instructions' },
      { role: Role.USER, content: 'hello' },
    ]
    const result = await ctx.trim(msgs, [50, 50], 60)

    assert.strictEqual(result.messages.length, 1)
    assert.strictEqual(result.messages[0]!.role, Role.SYSTEM)
  })

  describe('tool message pairing', () => {
    const toolCall: ToolCall = { id: 'call_abc', name: 'read_file', arguments: { path: 'x' } }
    const toolCall2: ToolCall = { id: 'call_def', name: 'write_file', arguments: { path: 'y' } }

    it('keeps assistant + tool pair when both fit', async () => {
      const msgs: Message[] = [
        { role: Role.USER, content: 'read file x' },
        { role: Role.ASSISTANT, content: '', toolCalls: [toolCall] },
        { role: Role.TOOL, toolCallId: 'call_abc', content: 'content of x' },
      ]
      const result = await ctx.trim(msgs, [5, 5, 5], 20)

      assert.strictEqual(result.messages.length, 3)
    })

    it('removes orphaned tool when assistant(toolCalls) is dropped', async () => {
      const msgs: Message[] = [
        { role: Role.USER, content: 'read file x' },
        { role: Role.ASSISTANT, content: '', toolCalls: [toolCall] },
        { role: Role.TOOL, toolCallId: 'call_abc', content: 'content of x' },
        { role: Role.USER, content: 'follow up' },
      ]
      const result = await ctx.trim(msgs, [5, 5, 5, 5], 12)

      assert.strictEqual(result.messages.length, 1)
      assert.strictEqual(result.messages[0]!.role, Role.USER)
      assert.strictEqual(result.messages[0]!.content, 'follow up')
    })

    it('keeps tool when its paired assistant is also kept', async () => {
      const msgs: Message[] = [
        { role: Role.USER, content: 'old question' },
        { role: Role.ASSISTANT, content: '', toolCalls: [toolCall] },
        { role: Role.TOOL, toolCallId: 'call_abc', content: 'old result' },
        { role: Role.USER, content: 'new question' },
      ]
      const result = await ctx.trim(msgs, [5, 5, 5, 5], 18)

      assert.strictEqual(result.messages.length, 3)
      assert.strictEqual(result.messages[0]!.role, Role.ASSISTANT)
      assert.strictEqual(result.messages[1]!.role, Role.TOOL)
      assert.strictEqual(result.messages[2]!.role, Role.USER)
      assert.strictEqual(result.messages[2]!.content, 'new question')
    })

    it('removes orphaned tools from middle of multiple exchanges', async () => {
      const msgs: Message[] = [
        { role: Role.USER, content: 'question' },
        { role: Role.ASSISTANT, content: '', toolCalls: [toolCall] },
        { role: Role.TOOL, toolCallId: 'call_abc', content: 'result' },
        { role: Role.ASSISTANT, content: '', toolCalls: [toolCall2] },
        { role: Role.TOOL, toolCallId: 'call_def', content: 'result 2' },
      ]
      const result = await ctx.trim(msgs, [5, 5, 5, 5, 5], 17)

      assert.strictEqual(result.messages.length, 2)
      assert.strictEqual(result.messages[0]!.role, Role.ASSISTANT)
      assert.strictEqual(result.messages[0]!.toolCalls?.length, 1)
      assert.strictEqual(result.messages[0]!.toolCalls![0]!.id, 'call_def')
      assert.strictEqual(result.messages[1]!.role, Role.TOOL)
      assert.strictEqual(result.messages[1]!.toolCallId, 'call_def')
    })
  })
})
