import { describe, it } from 'node:test'
import assert from 'node:assert'

import { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { Tool } from '@/core/tool/tool.interface.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'

class StubTool implements Tool {
  readonly name: string
  readonly description = 'A stub tool'
  readonly parameters: ToolParameters = { properties: {} }

  constructor(name: string) {
    this.name = name
  }

  validate(): ValidationResult<Record<string, unknown>> {
    return { ok: true, args: {} }
  }
  safe(args: unknown): ValidationResult<unknown> {
    return { ok: true, args }
  }

  async execute(args: Record<string, unknown>, toolCallId: string): Promise<ToolResult> {
    return { toolCallId, output: `stub: ${String(args)}` }
  }
}

describe('ToolRegistry', () => {
  it('registers and retrieves a tool by name', () => {
    const registry = new ToolRegistry()
    const tool = new StubTool('greet')

    registry.register(tool)
    const result = registry.get('greet')

    assert.strictEqual(result, tool)
  })

  it('throws when registering a duplicate name', () => {
    const registry = new ToolRegistry()
    registry.register(new StubTool('greet'))

    assert.throws(() => registry.register(new StubTool('greet')), {
      message: "Tool 'greet' is already registered",
    })
  })

  it('throws when getting a non-existent tool', () => {
    const registry = new ToolRegistry()

    assert.throws(() => registry.get('nope'), {
      message: "Tool 'nope' not found",
    })
  })

  it('returns all registered tools', () => {
    const registry = new ToolRegistry()
    const a = new StubTool('a')
    const b = new StubTool('b')
    registry.register(a)
    registry.register(b)

    const all = registry.getAll()

    assert.strictEqual(all.length, 2)
    assert.ok(all.includes(a))
    assert.ok(all.includes(b))
  })

  it('getAll returns a snapshot, not a live reference', () => {
    const registry = new ToolRegistry()
    registry.register(new StubTool('first'))

    const snapshot = registry.getAll()
    registry.register(new StubTool('second'))

    assert.strictEqual(snapshot.length, 1)
    assert.strictEqual(registry.getAll().length, 2)
  })
})
