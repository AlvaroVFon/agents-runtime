import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Tool } from '@/core/tool/tool.interface.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'

class StubTool implements Tool {
  readonly name = 'test_tool'
  readonly description = 'A test tool'
  readonly parameters: ToolParameters = {
    properties: {
      msg: { type: 'string' },
    },
  }

  validate(args: Record<string, unknown>): ValidationResult<Record<string, unknown>> {
    return { ok: true, args }
  }
  safe(args: unknown): ValidationResult<unknown> {
    return { ok: true, args }
  }

  async execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult> {
    return { toolCallId, output: `executed: ${String(args['msg'])}` }
  }
}

describe('Tool', () => {
  it('concrete tool implements required fields', () => {
    const tool = new StubTool()
    assert.strictEqual(tool.name, 'test_tool')
    assert.strictEqual(tool.description, 'A test tool')
    assert.deepStrictEqual(tool.parameters, {
      properties: {
        msg: { type: 'string' },
      },
    })
  })

  it('execute returns ToolResult with toolCallId', async () => {
    const tool = new StubTool()
    const result = await tool.execute({ msg: 'hello' }, 'call_123')

    assert.strictEqual(result.toolCallId, 'call_123')
    assert.strictEqual(result.output, 'executed: hello')
  })

  it('execute handles empty args', async () => {
    const tool = new StubTool()
    const result = await tool.execute({}, 'call_456')

    assert.strictEqual(result.toolCallId, 'call_456')
    assert.strictEqual(result.output, 'executed: undefined')
  })

  it('multiple tools are independent instances', () => {
    const a = new StubTool()
    const b = new StubTool()

    assert.notStrictEqual(a, b)
    assert.strictEqual(a.name, b.name)
  })
})
