import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

import { ToolsWire } from '@/wire/tools.wire.js'
import { ToolName } from '@/core/tool/tool.types.js'

describe('ToolsWire', () => {
  let toolsWire: ToolsWire

  beforeEach(() => {
    toolsWire = new ToolsWire()
  })

  it('registers the five system tools when no identity tools are provided', () => {
    const registry = toolsWire.initialize()
    const names = registry
      .getAll()
      .map((t) => t.name)
      .sort()

    assert.deepStrictEqual(names, [
      ToolName.BASH,
      ToolName.GREP,
      ToolName.LIST_DIR,
      ToolName.READ_FILE,
      ToolName.WRITE_FILE,
    ])
  })

  it('appends identity tools to the registry when provided', () => {
    const fakeIdentityTool = {
      name: 'fake_identity_tool',
      description: 'fake',
      parameters: { properties: {} },
      execute: async () => ({ toolCallId: 't', output: 'ok' }),
    }

    const wire = new ToolsWire([fakeIdentityTool])
    const registry = wire.initialize()
    const names = registry.getAll().map((t) => t.name)

    assert.ok(names.includes('fake_identity_tool'))
    assert.ok(names.includes(ToolName.BASH))
    assert.ok(names.includes(ToolName.WRITE_FILE))
  })
})
