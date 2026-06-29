import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { AssumeIdentityTool } from '@/adapters/tools/system/assume_identity.tool.js'
import { FileIdentityRegistry } from '@/adapters/identities/file_identity_registry.adapter.js'

describe('AssumeIdentityTool', () => {
  let rootDir: string
  let tool: AssumeIdentityTool

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `assume_identity_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    tool = new AssumeIdentityTool(new FileIdentityRegistry(rootDir))
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  async function makeIdentity(
    name: string,
    manifest: Record<string, unknown>,
    sections: Record<string, Record<string, string>> = {},
  ): Promise<void> {
    const dir = join(rootDir, name)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'identity.json'), JSON.stringify(manifest), 'utf-8')
    for (const [sectionName, files] of Object.entries(sections)) {
      const sectionDir = join(dir, sectionName)
      await mkdir(sectionDir, { recursive: true })
      for (const [filename, content] of Object.entries(files)) {
        await writeFile(join(sectionDir, filename), content, 'utf-8')
      }
    }
  }

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, 'assume_identity')
      assert.ok(tool.description.length > 0)
      assert.ok(tool.parameters.properties['name'])
    })
  })

  describe('parse', () => {
    it('returns catalog mode when no args provided', () => {
      const result = tool.parse({})
      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.args.mode, 'catalog')
      }
    })

    it('returns profile mode with name when name is a string', () => {
      const result = tool.parse({ name: 'senior-debugger' })
      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.args.mode, 'profile')
        if (result.args.mode === 'profile') {
          assert.strictEqual(result.args.name, 'senior-debugger')
        }
      }
    })

    it('returns error when name is not a string', () => {
      const result = tool.parse({ name: 42 })
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('must be a string'))
      }
    })

    it('returns error when name is empty string', () => {
      const result = tool.parse({ name: '' })
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('must not be empty'))
      }
    })
  })

  describe('safe', () => {
    it('accepts catalog mode', () => {
      const result = tool.safe({ mode: 'catalog' })
      assert.strictEqual(result.ok, true)
    })

    it('accepts profile mode with name', () => {
      const result = tool.safe({ mode: 'profile', name: 'foo' })
      assert.strictEqual(result.ok, true)
    })
  })

  describe('execute — catalog mode (no name)', () => {
    it('lists available identities with taglines', async () => {
      await makeIdentity('senior-debugger', {
        name: 'senior-debugger',
        tagline: 'Hypothesis-driven debugging specialist.',
        description: 'Investigates non-trivial bugs.',
        roleAffinity: ['builder'],
      })
      await makeIdentity('system-architect', {
        name: 'system-architect',
        tagline: 'Tradeoff-driven architecture decisions.',
        description: 'Designs systems under constraints.',
        roleAffinity: ['planner', 'builder'],
      })

      const result = await tool.execute({}, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      assert.ok(result.output.includes('# Available identities'))
      assert.ok(result.output.includes('**senior-debugger**'))
      assert.ok(result.output.includes('**system-architect**'))
      assert.ok(result.output.includes('Hypothesis-driven'))
      assert.ok(result.output.includes('Tradeoff-driven'))
    })

    it('reports empty when no identities exist', async () => {
      const result = await tool.execute({}, 'call_2')

      assert.ok(result.output.includes('Available identities'))
      assert.ok(result.output.includes('none'))
    })
  })

  describe('execute — profile mode (with name)', () => {
    it('returns formatted profile with sections catalog', async () => {
      await makeIdentity(
        'senior-debugger',
        {
          name: 'senior-debugger',
          tagline: 'Hypothesis-driven debugging specialist.',
          description: 'Investigates non-trivial bugs, race conditions, flaky behavior.',
          roleAffinity: ['builder', 'reviewer'],
        },
        {
          principles: { 'a.md': 'x' },
          antiPatterns: { 'b.md': 'y' },
        },
      )

      const result = await tool.execute({ name: 'senior-debugger' }, 'call_3')

      assert.strictEqual(result.toolCallId, 'call_3')
      assert.ok(result.output.includes('# Identity: senior-debugger'))
      assert.ok(result.output.includes('> Hypothesis-driven debugging specialist.'))
      assert.ok(result.output.includes('**Description**'))
      assert.ok(result.output.includes('**Role affinity**: builder, reviewer'))
      assert.ok(result.output.includes('## Available sections'))
      assert.ok(result.output.includes('- principles'))
      assert.ok(result.output.includes('- antiPatterns'))
      assert.ok(result.output.includes('load_identity_section'))
    })

    it('handles identity with no sections', async () => {
      await makeIdentity('bare', {
        name: 'bare',
        tagline: 'Minimal identity.',
        description: 'No subdirectories.',
        roleAffinity: ['general'],
      })

      const result = await tool.execute({ name: 'bare' }, 'call_4')

      assert.ok(result.output.includes('# Identity: bare'))
      assert.ok(!result.output.includes('## Available sections'))
    })

    it('returns error for unknown identity', async () => {
      const result = await tool.execute({ name: 'ghost' }, 'call_5')

      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes("Identity 'ghost' not found"))
    })

    it('returns error for empty string name', async () => {
      const result = await tool.execute({ name: '' }, 'call_6')

      assert.strictEqual(result.output, 'Error: "name" must not be empty when provided')
    })

    it('returns error when name is not a string', async () => {
      const result = await tool.execute({ name: 42 }, 'call_7')

      assert.ok(result.output.startsWith('Error: '))
    })
  })
})
