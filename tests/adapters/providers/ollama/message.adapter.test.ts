import { describe, it } from 'node:test'
import assert from 'node:assert'

import { messageAdapter } from '@/adapters/providers/ollama/message.adapter.js'
import { Role, type Message } from '@/core/types/message.types.js'

describe('MessageAdapter', () => {
  describe('toOllama', () => {
    it('converts system message', () => {
      const msg: Message = { role: Role.SYSTEM, content: 'You are helpful' }
      const result = messageAdapter.toOllama(msg)
      assert.strictEqual(result.role, 'system')
      assert.strictEqual(result.content, 'You are helpful')
    })

    it('converts user message', () => {
      const msg: Message = { role: Role.USER, content: 'Hello' }
      const result = messageAdapter.toOllama(msg)
      assert.strictEqual(result.role, 'user')
      assert.strictEqual(result.content, 'Hello')
    })

    it('converts assistant message without tool calls', () => {
      const msg: Message = { role: Role.ASSISTANT, content: 'Sure!' }
      const result = messageAdapter.toOllama(msg)
      assert.strictEqual(result.role, 'assistant')
      assert.strictEqual(result.content, 'Sure!')
      assert.strictEqual(result.tool_calls, undefined)
    })

    it('converts assistant message with tool calls', () => {
      const msg: Message = {
        role: Role.ASSISTANT,
        content: '',
        toolCalls: [{ id: 'call_1', name: 'get_weather', arguments: { city: 'London' } }],
      }
      const result = messageAdapter.toOllama(msg)
      assert.strictEqual(result.role, 'assistant')
      assert.ok(result.tool_calls)
      assert.strictEqual(result.tool_calls.length, 1)
      assert.strictEqual(result.tool_calls[0]!.function.name, 'get_weather')
      assert.deepStrictEqual(result.tool_calls[0]!.function.arguments, { city: 'London' })
    })

    it('converts tool result message', () => {
      const msg: Message = { role: Role.TOOL, toolCallId: 'call_1', content: '22°C' }
      const result = messageAdapter.toOllama(msg)
      assert.strictEqual(result.role, 'tool')
      assert.strictEqual(result.content, '22°C')
    })
  })

  describe('toOllamaMany', () => {
    it('converts multiple messages', () => {
      const messages: Message[] = [
        { role: Role.SYSTEM, content: 'Be helpful' },
        { role: Role.USER, content: 'Hi' },
        { role: Role.ASSISTANT, content: 'Hello!' },
      ]
      const result = messageAdapter.toOllamaMany(messages)
      assert.strictEqual(result.length, 3)
      assert.strictEqual(result[0]!.role, 'system')
      assert.strictEqual(result[1]!.role, 'user')
      assert.strictEqual(result[2]!.role, 'assistant')
    })

    it('returns empty array for no messages', () => {
      assert.deepStrictEqual(messageAdapter.toOllamaMany([]), [])
    })
  })
})
