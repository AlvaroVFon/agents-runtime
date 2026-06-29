import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { LoadIdentitySectionTool } from '@/adapters/tools/system/load_identity_section.tool.js'
import { FileIdentityRegistry } from '@/adapters/identities/file_identity_registry.adapter.js'

describe('LoadIdentitySectionTool', () => {
  let rootDir: string
  let tool: LoadIdentitySectionTool

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `load_section_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    tool = new LoadIdentitySectionTool(new FileIdentityRegistry(rootDir))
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

  const baseManifest = {
    name: 'senior-debugger',
    tagline: 'Debugger.',
    description: 'Debugs things.',
    roleAffinity: ['builder'],
  }

  describe('metadata', () => {
    it('exposes name, description, and required parameters', () => {
      assert.strictEqual(tool.name, 'load_identity_section')
      assert.ok(tool.description.length > 0)
      assert.deepStrictEqual(tool.parameters.required, ['name', 'section'])
    })
  })

  describe('parse', () => {
    it('returns ok with typed args when both are present', () => {
      const result = tool.parse({ name: 'senior-debugger', section: 'principles' })
      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.args, {
          name: 'senior-debugger',
          section: 'principles',
        })
      }
    })

    it('returns error when name is missing', () => {
      const result = tool.parse({ section: 'principles' })
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('"name"'))
      }
    })

    it('returns error when name is not a string', () => {
      const result = tool.parse({ name: 42, section: 'principles' })
      assert.strictEqual(result.ok, false)
    })

    it('returns error when section is missing', () => {
      const result = tool.parse({ name: 'senior-debugger' })
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('"section"'))
      }
    })

    it('returns error when section is not a string', () => {
      const result = tool.parse({ name: 'senior-debugger', section: 42 })
      assert.strictEqual(result.ok, false)
    })

    it('returns error when name is empty string', () => {
      const result = tool.parse({ name: '', section: 'principles' })
      assert.strictEqual(result.ok, false)
    })

    it('returns error when section is empty string', () => {
      const result = tool.parse({ name: 'senior-debugger', section: '' })
      assert.strictEqual(result.ok, false)
    })
  })

  describe('execute', () => {
    it('returns concatenated section content with file headers', async () => {
      await makeIdentity('senior-debugger', baseManifest, {
        principles: {
          'hypothesis.md': '## Hypothesis\n\nForm a hypothesis first.',
          'binary-search.md': '## Binary search\n\nHalve the search space.',
        },
      })

      const result = await tool.execute(
        { name: 'senior-debugger', section: 'principles' },
        'call_1',
      )

      assert.strictEqual(result.toolCallId, 'call_1')
      assert.ok(result.output.includes('# Section: principles of senior-debugger'))
      assert.ok(result.output.includes('## hypothesis.md'))
      assert.ok(result.output.includes('Form a hypothesis first'))
      assert.ok(result.output.includes('## binary-search.md'))
      assert.ok(result.output.includes('Halve the search space'))
    })

    it('returns empty section message when no markdown files', async () => {
      await makeIdentity('senior-debugger', baseManifest, {
        empty: {},
      })

      const result = await tool.execute({ name: 'senior-debugger', section: 'empty' }, 'call_2')

      assert.ok(result.output.includes('(empty'))
    })

    it('returns error when section does not exist', async () => {
      await makeIdentity('senior-debugger', baseManifest)

      const result = await tool.execute(
        { name: 'senior-debugger', section: 'nonexistent' },
        'call_3',
      )

      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes("Section 'nonexistent' not found"))
    })

    it('returns error when name is missing', async () => {
      const result = await tool.execute({ section: 'principles' }, 'call_4')

      assert.strictEqual(result.output, 'Error: "name" must be a non-empty string')
    })

    it('returns error when section is missing', async () => {
      const result = await tool.execute({ name: 'senior-debugger' }, 'call_5')

      assert.strictEqual(result.output, 'Error: "section" must be a non-empty string')
    })

    it('trims trailing whitespace from file content', async () => {
      await makeIdentity('senior-debugger', baseManifest, {
        principles: { 'a.md': 'content\n\n\n' },
      })

      const result = await tool.execute(
        { name: 'senior-debugger', section: 'principles' },
        'call_6',
      )

      assert.ok(!result.output.endsWith('\n\n\n'))
    })
  })
})
