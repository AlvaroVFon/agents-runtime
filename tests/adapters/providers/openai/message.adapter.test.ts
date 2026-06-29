import { describe, it } from 'node:test'
import assert from 'node:assert'

import { Role } from '@/core/types/message.types.js'
import { messageAdapter } from '@/adapters/providers/openai/message.adapter.js'

describe('MessageAdapter', () => {
  describe('toOpenAI()', () => {
    it('converts system message', () => {
      const result = messageAdapter.toOpenAI({ role: Role.SYSTEM, content: 'Be helpful' })
      assert.strictEqual(result.role, 'system')
      assert.strictEqual(result.content, 'Be helpful')
    })

    it('converts user message', () => {
      const result = messageAdapter.toOpenAI({ role: Role.USER, content: 'Hello' })
      assert.strictEqual(result.role, 'user')
      assert.strictEqual(result.content, 'Hello')
    })

    it('converts assistant message without tool calls', () => {
      const result = messageAdapter.toOpenAI({ role: Role.ASSISTANT, content: 'Hi!' })
      assert.strictEqual(result.role, 'assistant')
      assert.strictEqual(result.content, 'Hi!')
    })

    it('converts assistant message with tool calls', () => {
      const result = messageAdapter.toOpenAI({
        role: Role.ASSISTANT,
        content: '',
        toolCalls: [{ id: 'call_1', name: 'get_weather', arguments: { city: 'London' } }],
      })
      assert.strictEqual(result.role, 'assistant')
      assert.strictEqual(result.content, '')
      assert.ok(result.tool_calls)
      assert.strictEqual(result.tool_calls!.length, 1)
      const toolCall = result.tool_calls![0] as unknown as Record<string, unknown>
      const func = toolCall.function as unknown as Record<string, unknown>
      assert.strictEqual(func.name, 'get_weather')
      assert.strictEqual(func.arguments, '{"city":"London"}')
    })

    it('converts tool message', () => {
      const result = messageAdapter.toOpenAI({
        role: Role.TOOL,
        toolCallId: 'call_1',
        content: 'Sunny',
      })
      assert.strictEqual(result.role, 'tool')
      assert.strictEqual(result.content, 'Sunny')
      assert.strictEqual((result as unknown as Record<string, string>).tool_call_id, 'call_1')
    })

    it('throws on unknown role', () => {
      assert.throws(() =>
        messageAdapter.toOpenAI({ role: 'unknown' as Role, content: 'x' } as never),
      )
    })
  })

  describe('toOpenAIMany()', () => {
    it('converts multiple messages', () => {
      const result = messageAdapter.toOpenAIMany([
        { role: Role.SYSTEM, content: 'Be helpful' },
        { role: Role.USER, content: 'Hello' },
      ])
      assert.strictEqual(result.length, 2)
      assert.strictEqual(result[0]!.role, 'system')
      assert.strictEqual(result[1]!.role, 'user')
    })
  })

  describe('toDomainToolCalls()', () => {
    it('converts SDK tool calls to domain format', () => {
      const result = messageAdapter.toDomainToolCalls([
        {
          id: 'call_abc',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"London"}' },
        },
      ])
      assert.strictEqual(result.length, 1)
      assert.strictEqual(result[0]!.id, 'call_abc')
      assert.strictEqual(result[0]!.name, 'get_weather')
      assert.deepStrictEqual(result[0]!.arguments, { city: 'London' })
    })

    it('filters out custom tool calls', () => {
      const result = messageAdapter.toDomainToolCalls([
        {
          id: 'call_abc',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"London"}' },
        },
        { id: 'call_xyz', type: 'custom' as never, function: { name: 'x', arguments: '{}' } },
      ])
      assert.strictEqual(result.length, 1)
      assert.strictEqual(result[0]!.name, 'get_weather')
    })
  })
})
