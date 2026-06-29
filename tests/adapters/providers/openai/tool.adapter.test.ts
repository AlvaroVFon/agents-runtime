import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Tool } from '@/core/tool/tool.interface.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { ToolParameters } from '@/core/tool/types.js'
import { toolAdapter } from '@/adapters/providers/openai/tool.adapter.js'

const stubTool = new (class implements Tool {
  readonly name = 'get_weather'
  readonly description = 'Get the weather for a city'
  readonly parameters: ToolParameters = {
    properties: {
      city: { type: 'string', description: 'City name' },
      unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
    },
    required: ['city'],
  }
  validate = () => ({ ok: true, args: {} }) as const
  execute = async () => ({ toolCallId: '', output: '' })
  safe = (args: unknown) => ({ ok: true, args }) as const
})()

describe('ToolAdapter', () => {
  describe('toSDK()', () => {
    it('converts tools to SDK format', () => {
      const result = toolAdapter.toSDK([stubTool])
      assert.strictEqual(result.length, 1)
      assert.strictEqual(result[0]!.type, 'function')
      assert.strictEqual(result[0]!.function.name, 'get_weather')
      assert.strictEqual(result[0]!.function.description, 'Get the weather for a city')
    })

    it('builds parameter schema', () => {
      const result = toolAdapter.toSDK([stubTool])
      const func = result[0]!.function as unknown as Record<string, unknown>
      const params = func.parameters as unknown as Record<string, unknown>
      assert.strictEqual(params.type, 'object')
      assert.ok(params.properties)
      assert.deepStrictEqual(params.required, ['city'])
    })

    it('returns empty array for no tools', () => {
      assert.deepStrictEqual(toolAdapter.toSDK([]), [])
    })

    it('works with registry tools', () => {
      const registry = new ToolRegistry()
      registry.register(stubTool)
      const result = toolAdapter.toSDK(registry.getAll())
      assert.strictEqual(result.length, 1)
    })
  })

  describe('toDomain()', () => {
    it('converts SDK tool call to domain format', () => {
      const result = toolAdapter.toDomain({
        id: 'call_abc',
        type: 'function',
        function: { name: 'get_weather', arguments: '{"city":"London"}' },
      })
      assert.strictEqual(result.id, 'call_abc')
      assert.strictEqual(result.name, 'get_weather')
      assert.deepStrictEqual(result.arguments, { city: 'London' })
    })
  })

  describe('toDomainMany()', () => {
    it('converts multiple tool calls', () => {
      const result = toolAdapter.toDomainMany([
        {
          id: 'call_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"London"}' },
        },
        {
          id: 'call_2',
          type: 'function',
          function: { name: 'get_time', arguments: '{"tz":"UTC"}' },
        },
      ])
      assert.strictEqual(result.length, 2)
      assert.strictEqual(result[0]!.name, 'get_weather')
      assert.strictEqual(result[1]!.name, 'get_time')
    })
  })
})
