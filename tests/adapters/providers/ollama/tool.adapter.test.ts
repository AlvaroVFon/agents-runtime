import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Tool } from '@/core/tool/tool.interface.js'
import type { ToolParameters, ValidationResult } from '@/core/tool/types.js'
import { toolAdapter } from '@/adapters/providers/ollama/tool.adapter.js'
class TestTool implements Tool {
  readonly name = 'test_func'
  readonly description = 'A test function'
  readonly parameters: ToolParameters = {
    properties: {
      input: { type: 'string' },
    },
  }

  validate(args: Record<string, unknown>): ValidationResult<Record<string, unknown>> {
    return { ok: true, args }
  }
  safe(args: unknown): ValidationResult<unknown> {
    return { ok: true, args }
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

    it('translates ToolParameters to JSON Schema with required field', () => {
      class RequiredTool implements Tool {
        readonly name = 'with_required'
        readonly description = 'has required'
        readonly parameters: ToolParameters = {
          properties: {
            name: { type: 'string', description: 'the name' },
            age: { type: 'number' },
          },
          required: ['name'],
        }
        validate(): ValidationResult<Record<string, unknown>> {
          return { ok: true, args: {} }
        }
        safe(args: unknown): ValidationResult<unknown> {
          return { ok: true, args }
        }
        async execute() {
          return { toolCallId: '', output: '' }
        }
      }

      const result = toolAdapter.toOllama([new RequiredTool()])

      assert.strictEqual(result[0]!.function.parameters?.type, 'object')
      assert.deepStrictEqual(result[0]!.function.parameters?.required, ['name'])
      assert.ok(result[0]!.function.parameters?.properties)
    })

    it('translates nested object properties', () => {
      class NestedTool implements Tool {
        readonly name = 'nested'
        readonly description = 'has nested'
        readonly parameters: ToolParameters = {
          properties: {
            user: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                age: { type: 'number' },
              },
            },
          },
        }
        validate(): ValidationResult<Record<string, unknown>> {
          return { ok: true, args: {} }
        }
        safe(args: unknown): ValidationResult<unknown> {
          return { ok: true, args }
        }
        async execute() {
          return { toolCallId: '', output: '' }
        }
      }

      const result = toolAdapter.toOllama([new NestedTool()])
      const user = result[0]!.function.parameters?.properties?.['user'] as Record<string, unknown>

      assert.ok(user)
      assert.strictEqual(user['type'], 'object')
      assert.ok(user['properties'])
    })

    it('translates array items', () => {
      class ArrayTool implements Tool {
        readonly name = 'arr'
        readonly description = 'has array'
        readonly parameters: ToolParameters = {
          properties: {
            tags: {
              type: 'array',
              items: { type: 'string' },
            },
          },
        }
        validate(): ValidationResult<Record<string, unknown>> {
          return { ok: true, args: {} }
        }
        safe(args: unknown): ValidationResult<unknown> {
          return { ok: true, args }
        }
        async execute() {
          return { toolCallId: '', output: '' }
        }
      }

      const result = toolAdapter.toOllama([new ArrayTool()])
      const tags = result[0]!.function.parameters?.properties?.['tags'] as Record<string, unknown>

      assert.strictEqual(tags['type'], 'array')
      assert.ok(tags['items'])
    })

    it('translates enum values', () => {
      class EnumTool implements Tool {
        readonly name = 'with_enum'
        readonly description = 'has enum'
        readonly parameters: ToolParameters = {
          properties: {
            color: { type: 'string', enum: ['red', 'green', 'blue'] },
          },
        }
        validate(): ValidationResult<Record<string, unknown>> {
          return { ok: true, args: {} }
        }
        safe(args: unknown): ValidationResult<unknown> {
          return { ok: true, args }
        }
        async execute() {
          return { toolCallId: '', output: '' }
        }
      }

      const result = toolAdapter.toOllama([new EnumTool()])
      const color = result[0]!.function.parameters?.properties?.['color'] as Record<string, unknown>

      assert.deepStrictEqual(color['enum'], ['red', 'green', 'blue'])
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
