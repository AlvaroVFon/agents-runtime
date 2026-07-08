import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { ToolsWire } from '@/wire/tools_wire.js'
import { IdentitiesWire } from '@/wire/identities_wire.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { ToolName } from '@core/tool/tool_types.js'

describe('IdentitiesWire', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `identities_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('creates a registry pointing at the configured identities directory', async () => {
    const identityDir = join(rootDir, 'identities')
    await mkdir(join(identityDir, 'senior-debugger'), { recursive: true })
    await writeFile(
      join(identityDir, 'senior-debugger', 'identity.json'),
      JSON.stringify({
        name: 'senior-debugger',
        tagline: 'tagline',
        description: 'description',
        roleAffinity: ['builder'],
      }),
      'utf-8',
    )

    const paths = new FilePaths({ identitiesDir: identityDir })
    const config = new DefaultConfigService(paths)
    const wire = new IdentitiesWire(config, paths)
    const { registry, tools } = wire.initialize()

    const names = await registry.list()
    assert.deepStrictEqual(names, ['senior-debugger'])
    assert.strictEqual(tools.length, 3)
  })

  it('returns the three identity tools (push_identity, pop_identity, load_identity_section)', () => {
    const paths = new FilePaths({ identitiesDir: rootDir })
    const config = new DefaultConfigService(paths)
    const wire = new IdentitiesWire(config, paths)
    const { tools } = wire.initialize()

    const toolNames = tools.map((t) => t.name).sort()
    assert.deepStrictEqual(toolNames, [
      ToolName.LOAD_IDENTITY_SECTION,
      ToolName.POP_IDENTITY,
      ToolName.PUSH_IDENTITY,
    ])
  })
})

describe('ToolsWire with identities', () => {
  it('registers the system tools when no identity tools are passed', () => {
    const wire = new ToolsWire()
    const registry = wire.initialize()

    const names = registry
      .getAll()
      .map((t) => t.name)
      .sort()
    assert.ok(names.includes(ToolName.BASH))
    assert.ok(names.includes(ToolName.READ_FILE))
    assert.ok(names.includes(ToolName.WRITE_FILE))
    assert.ok(names.includes(ToolName.LIST_DIR))
    assert.ok(names.includes(ToolName.GREP))
    assert.ok(!names.includes(ToolName.PUSH_IDENTITY))
    assert.ok(!names.includes(ToolName.POP_IDENTITY))
    assert.ok(!names.includes(ToolName.LOAD_IDENTITY_SECTION))
  })

  it('registers identity tools alongside the system tools', () => {
    const fakeTool = {
      name: 'fake_tool',
      description: 'fake',
      parameters: { properties: {} },
      execute: async () => ({ toolCallId: 't', output: 'ok' }),
    }

    const wire = new ToolsWire([fakeTool])
    const registry = wire.initialize()

    const all = registry.getAll().map((t) => t.name)
    assert.ok(all.includes('fake_tool'))
    assert.ok(all.includes(ToolName.BASH))
  })
})
