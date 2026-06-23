import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters } from '@/core/tool/types.js'
import { toolAdapter } from '@/libs/providers/ollama/tool.adapter.js'
class TestTool implements Tool {
  readonly name = 'test_func'
  readonly description = 'A test function'
  readonly parameters: ToolParameters = {
    properties: {
      input: { type: 'string' },
    },
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
  ): Promise<{ toolCallId: string; output: string }> {
    return { toolCallId, output: `executed: ${String(args['input'])}` }
  }
}

describe('ToolAdapter', () => {
  describe('toOllama', () => {
    it('converts domain tools to Ollama format', () => {
      const result = toolAdapter.toOllama([new TestTool()])
      assert.strictEqual(result.length, 1)
      assert.strictEqual(result[0]!.type, 'function')
      assert.strictEqual(result[0]!.function.name, 'test_func')
      assert.strictEqual(result[0]!.function.description, 'A test function')
    })

    it('returns empty array for no tools', () => {
      const result = toolAdapter.toOllama([])
      assert.deepStrictEqual(result, [])
    })
  })

  describe('toDomain', () => {
    it('converts Ollama tool call to domain format', () => {
      const result = toolAdapter.toDomain({
        function: { name: 'get_weather', arguments: { city: 'London' } },
      })

      assert.ok(result.id.startsWith('call_'))
      assert.strictEqual(result.name, 'get_weather')
      assert.deepStrictEqual(result.arguments, { city: 'London' })
    })

    it('generates unique IDs for each call', () => {
      const a = toolAdapter.toDomain({ function: { name: 'fn', arguments: {} } })
      const b = toolAdapter.toDomain({ function: { name: 'fn', arguments: {} } })
      assert.notStrictEqual(a.id, b.id)
    })
  })

  describe('toDomainMany', () => {
    it('converts multiple calls', () => {
      const calls = [
        { function: { name: 'fn_a', arguments: { x: 1 } } },
        { function: { name: 'fn_b', arguments: { y: 2 } } },
      ]

      const result = toolAdapter.toDomainMany(calls)
      assert.strictEqual(result.length, 2)
      assert.strictEqual(result[0]!.name, 'fn_a')
      assert.strictEqual(result[1]!.name, 'fn_b')
    })

    it('returns empty array for empty input', () => {
      assert.deepStrictEqual(toolAdapter.toDomainMany([]), [])
    })
  })
})
