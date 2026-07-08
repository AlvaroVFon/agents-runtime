import { describe, it } from 'node:test'
import assert from 'node:assert'
import { resolve } from 'node:path'

import { FileIdentityRegistry } from '@adapters/identities/file_identity_registry.js'
import { PushIdentityTool } from '@core/tool/push_identity_tool.js'
import { IdentityContext } from '@core/identities/identity_context.js'
import { LoadIdentitySectionTool } from '@core/tool/load_identity_section_tool.js'

const REPO_ROOT = resolve(import.meta.dirname, '..', '..')
const IDENTITIES_DIR = resolve(REPO_ROOT, 'identities')

describe('Seed identities', () => {
  const registry = new FileIdentityRegistry(IDENTITIES_DIR)

  describe('registry discovers all 3 seed identities', () => {
    it('lists senior-debugger, system-architect, security-reviewer', async () => {
      const names = await registry.list()
      assert.deepStrictEqual(names, ['security-reviewer', 'senior-debugger', 'system-architect'])
    })
  })

  describe('every identity has a valid manifest', () => {
    const expected = [
      { name: 'senior-debugger', roles: ['builder', 'reviewer'] },
      { name: 'system-architect', roles: ['planner', 'builder'] },
      { name: 'security-reviewer', roles: ['reviewer', 'builder'] },
    ]

    for (const { name, roles } of expected) {
      it(`${name} has the expected profile`, async () => {
        const manifest = await registry.get(name)
        assert.strictEqual(manifest.name, name)
        assert.ok(manifest.tagline.length > 0, `${name} must have a tagline`)
        assert.ok(
          manifest.description.length > 20,
          `${name} description must be substantive (got: ${manifest.description.length} chars)`,
        )
        assert.deepStrictEqual(manifest.roleAffinity, roles)
      })
    }
  })

  describe('every identity has the expected sections', () => {
    const expectedSections = ['principles', 'anti-patterns', 'examples']

    for (const name of ['senior-debugger', 'system-architect', 'security-reviewer']) {
      it(`${name} exposes principles, anti-patterns, examples`, async () => {
        const sections = await registry.listSections(name)
        for (const expected of expectedSections) {
          assert.ok(
            sections.includes(expected),
            `${name} should have '${expected}' section, got: ${sections.join(', ')}`,
          )
        }
      })
    }
  })

  describe('every section is non-empty and contains at least one markdown file', () => {
    for (const name of ['senior-debugger', 'system-architect', 'security-reviewer']) {
      for (const section of ['principles', 'anti-patterns', 'examples']) {
        it(`${name}/${section} has at least one markdown file`, async () => {
          const s = await registry.getSection(name, section)
          assert.ok(s.files.length >= 1, `${name}/${section} should have at least one file, got 0`)
          for (const file of s.files) {
            assert.ok(
              file.content.length > 100,
              `${name}/${section}/${file.filename} should be substantive (got: ${file.content.length} chars)`,
            )
          }
        })
      }
    }
  })

  describe('anti-platitude check', () => {
    const platitudes = [
      'be thorough',
      'consider edge cases',
      'be careful',
      'think about it',
      'do your best',
    ]

    for (const name of ['senior-debugger', 'system-architect', 'security-reviewer']) {
      it(`${name} content does not contain obvious platitudes`, async () => {
        const sections = await registry.listSections(name)
        for (const section of sections) {
          const s = await registry.getSection(name, section)
          const combined = s.files.map((f) => f.content.toLowerCase()).join(' ')
          for (const platitude of platitudes) {
            assert.ok(
              !combined.includes(platitude),
              `${name}/${section} contains platitude: "${platitude}"`,
            )
          }
        }
      })
    }
  })

  describe('end-to-end tool flow', () => {
    const context = new IdentityContext()
    const push = new PushIdentityTool(registry, context)
    const load = new LoadIdentitySectionTool(registry)

    it('push_identity returns profile with sections catalog', async () => {
      const result = await push.execute({ name: 'senior-debugger' }, 'call_1')
      assert.ok(!result.output.startsWith('Error:'))
      assert.ok(result.output.includes('✓ Pushed **senior-debugger**'))
      assert.ok(result.output.includes('- principles'))
      assert.ok(result.output.includes('- anti-patterns'))
      assert.ok(result.output.includes('- examples'))
    })

    it('push_identity pushes to the identity stack', async () => {
      // context already has senior-debugger from previous test
      assert.strictEqual(context.current?.name, 'senior-debugger')
    })

    it('load_identity_section returns substantive content', async () => {
      const result = await load.execute(
        { name: 'senior-debugger', section: 'principles' },
        'call_2',
      )
      assert.ok(!result.output.startsWith('Error:'))
      assert.ok(result.output.includes('# Section: principles of senior-debugger'))
      assert.ok(result.output.includes('## '))
      assert.ok(result.output.length > 500)
    })

    it('push_identity with no args lists all 3 identities', async () => {
      const result = await push.execute({}, 'call_3')
      assert.ok(result.output.includes('**senior-debugger**'))
      assert.ok(result.output.includes('**system-architect**'))
      assert.ok(result.output.includes('**security-reviewer**'))
    })
  })
})
