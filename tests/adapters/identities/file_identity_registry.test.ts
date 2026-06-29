import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import {
  FileIdentityRegistry,
  validateIdentityManifest,
} from '@/adapters/identities/file_identity_registry.adapter.js'

describe('FileIdentityRegistry', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `identity_registry_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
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

  const validManifest = {
    name: 'senior-debugger',
    tagline: 'Hypothesis-driven debugging specialist.',
    description: 'Use when investigating non-trivial bugs, race conditions, or flaky behavior.',
    roleAffinity: ['builder', 'reviewer'],
  }

  describe('list', () => {
    it('returns an empty array when no identities exist', async () => {
      const registry = new FileIdentityRegistry(rootDir)

      assert.deepStrictEqual(await registry.list(), [])
    })

    it('returns sorted names of directories that contain identity.json', async () => {
      await makeIdentity('senior-debugger', validManifest)
      await makeIdentity('system-architect', { ...validManifest, name: 'system-architect' })
      await makeIdentity('security-reviewer', { ...validManifest, name: 'security-reviewer' })

      const registry = new FileIdentityRegistry(rootDir)
      const names = await registry.list()

      assert.deepStrictEqual(names, ['security-reviewer', 'senior-debugger', 'system-architect'])
    })

    it('skips directories that lack identity.json', async () => {
      await makeIdentity('senior-debugger', validManifest)
      await mkdir(join(rootDir, 'not-an-identity'), { recursive: true })
      await writeFile(join(rootDir, 'stray.txt'), 'hello', 'utf-8')

      const registry = new FileIdentityRegistry(rootDir)

      assert.deepStrictEqual(await registry.list(), ['senior-debugger'])
    })

    it('skips hidden directories', async () => {
      await makeIdentity('senior-debugger', validManifest)
      await mkdir(join(rootDir, '.hidden'), { recursive: true })
      await writeFile(join(rootDir, '.hidden', 'identity.json'), '{}', 'utf-8')

      const registry = new FileIdentityRegistry(rootDir)

      assert.deepStrictEqual(await registry.list(), ['senior-debugger'])
    })

    it('throws when the root directory does not exist', async () => {
      const registry = new FileIdentityRegistry(join(rootDir, 'missing'))

      await assert.rejects(() => registry.list(), /Cannot read identities root directory/)
    })
  })

  describe('get', () => {
    it('returns the parsed manifest for a valid identity', async () => {
      await makeIdentity('senior-debugger', validManifest)

      const registry = new FileIdentityRegistry(rootDir)
      const manifest = await registry.get('senior-debugger')

      assert.deepStrictEqual(manifest, validManifest)
    })

    it('throws when the identity does not exist', async () => {
      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(() => registry.get('ghost'), /Identity 'ghost' not found/)
    })

    it('throws when identity.json is malformed JSON', async () => {
      await mkdir(join(rootDir, 'broken'), { recursive: true })
      await writeFile(join(rootDir, 'broken', 'identity.json'), '{not json', 'utf-8')

      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(() => registry.get('broken'), /has malformed JSON/)
    })

    it('throws when identity.json fails validation (missing tagline)', async () => {
      await makeIdentity('incomplete', {
        name: 'incomplete',
        description: 'No tagline here',
        roleAffinity: ['builder'],
      })

      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(() => registry.get('incomplete'), /validation failed.*tagline/)
    })

    it('throws when name field does not match directory name', async () => {
      await makeIdentity('mismatch', { ...validManifest, name: 'different-name' })

      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(() => registry.get('mismatch'), /must match directory name/)
    })

    it('aggregates multiple validation errors in a single message', async () => {
      await makeIdentity('bad', {
        name: 'bad',
        // missing tagline, description
        roleAffinity: ['wizard'],
      })

      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(
        () => registry.get('bad'),
        (err: Error) => {
          return (
            err.message.includes('tagline') &&
            err.message.includes('description') &&
            err.message.includes('roleAffinity')
          )
        },
      )
    })
  })

  describe('listSections', () => {
    it('returns sorted subdirectory names of the identity', async () => {
      await makeIdentity('senior-debugger', validManifest, {
        principles: { 'hypothesis.md': '# Hyp' },
        antiPatterns: { 'mistakes.md': '# Avoid' },
        examples: { 'race.md': '# Race' },
      })

      const registry = new FileIdentityRegistry(rootDir)
      const sections = await registry.listSections('senior-debugger')

      assert.deepStrictEqual(sections, ['antiPatterns', 'examples', 'principles'])
    })

    it('returns an empty array when the identity has no subdirectories', async () => {
      await makeIdentity('bare', { ...validManifest, name: 'bare' })

      const registry = new FileIdentityRegistry(rootDir)

      assert.deepStrictEqual(await registry.listSections('bare'), [])
    })

    it('does not list identity.json as a section', async () => {
      await makeIdentity('senior-debugger', validManifest, {
        principles: { 'a.md': 'x' },
      })

      const registry = new FileIdentityRegistry(rootDir)
      const sections = await registry.listSections('senior-debugger')

      assert.ok(!sections.includes('identity.json'))
    })

    it('skips hidden subdirectories', async () => {
      await makeIdentity('senior-debugger', validManifest, {
        principles: { 'a.md': 'x' },
      })
      await mkdir(join(rootDir, 'senior-debugger', '.private'), { recursive: true })

      const registry = new FileIdentityRegistry(rootDir)
      const sections = await registry.listSections('senior-debugger')

      assert.deepStrictEqual(sections, ['principles'])
    })

    it('throws when the identity directory does not exist', async () => {
      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(() => registry.listSections('ghost'), /Cannot list sections/)
    })
  })

  describe('getSection', () => {
    it('returns all markdown files in the section, sorted by filename', async () => {
      await makeIdentity('senior-debugger', validManifest, {
        principles: {
          'binary-search.md': '## Binary\n\nHalve the search space.',
          'hypothesis.md': '## Hypothesis\n\nForm a hypothesis first.',
        },
      })

      const registry = new FileIdentityRegistry(rootDir)
      const section = await registry.getSection('senior-debugger', 'principles')

      assert.strictEqual(section.name, 'principles')
      assert.deepStrictEqual(
        section.files.map((f) => f.filename),
        ['binary-search.md', 'hypothesis.md'],
      )
      assert.ok(section.files[0]!.content.includes('Halve the search space'))
    })

    it('returns an empty section when there are no markdown files', async () => {
      await makeIdentity('senior-debugger', validManifest, {
        empty: {},
      })

      const registry = new FileIdentityRegistry(rootDir)
      const section = await registry.getSection('senior-debugger', 'empty')

      assert.deepStrictEqual(section.files, [])
    })

    it('ignores non-markdown files in the section', async () => {
      const dir = join(rootDir, 'senior-debugger')
      await mkdir(join(dir, 'principles'), { recursive: true })
      await writeFile(join(dir, 'identity.json'), JSON.stringify(validManifest), 'utf-8')
      await writeFile(join(dir, 'principles', 'real.md'), '# Real', 'utf-8')
      await writeFile(join(dir, 'principles', 'notes.txt'), 'ignore me', 'utf-8')

      const registry = new FileIdentityRegistry(rootDir)
      const section = await registry.getSection('senior-debugger', 'principles')

      assert.strictEqual(section.files.length, 1)
      assert.strictEqual(section.files[0]!.filename, 'real.md')
    })

    it('throws when the section does not exist', async () => {
      await makeIdentity('senior-debugger', validManifest)

      const registry = new FileIdentityRegistry(rootDir)

      await assert.rejects(
        () => registry.getSection('senior-debugger', 'nonexistent'),
        /Section 'nonexistent' not found/,
      )
    })
  })
})

describe('validateIdentityManifest', () => {
  const valid = {
    name: 'foo',
    tagline: 'short pitch',
    description: 'longer description',
    roleAffinity: ['builder'],
  }

  it('returns ok with manifest for a valid object', () => {
    const result = validateIdentityManifest(valid, 'foo')
    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.deepStrictEqual(result.manifest, valid)
    }
  })

  it('rejects null', () => {
    const result = validateIdentityManifest(null, 'foo')
    assert.strictEqual(result.ok, false)
  })

  it('rejects non-object values', () => {
    assert.strictEqual(validateIdentityManifest('string', 'foo').ok, false)
    assert.strictEqual(validateIdentityManifest(42, 'foo').ok, false)
    assert.strictEqual(validateIdentityManifest([], 'foo').ok, false)
  })

  it('rejects when name field is missing', () => {
    const result = validateIdentityManifest({ ...valid, name: undefined }, 'foo')
    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.errors.some((e) => e.field === 'name'))
    }
  })

  it('rejects when name field is empty string', () => {
    const result = validateIdentityManifest({ ...valid, name: '' }, 'foo')
    assert.strictEqual(result.ok, false)
  })

  it('rejects when name field does not match expectedName', () => {
    const result = validateIdentityManifest(valid, 'bar')
    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      const nameError = result.errors.find((e) => e.field === 'name')
      assert.ok(nameError)
      assert.ok(nameError!.message.includes('bar'))
    }
  })

  it('rejects when tagline is missing', () => {
    const { tagline, ...rest } = valid
    void tagline
    const result = validateIdentityManifest(rest, 'foo')
    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.errors.some((e) => e.field === 'tagline'))
    }
  })

  it('rejects when roleAffinity is not an array', () => {
    const result = validateIdentityManifest({ ...valid, roleAffinity: 'builder' }, 'foo')
    assert.strictEqual(result.ok, false)
  })

  it('rejects when roleAffinity is empty', () => {
    const result = validateIdentityManifest({ ...valid, roleAffinity: [] }, 'foo')
    assert.strictEqual(result.ok, false)
  })

  it('rejects invalid role values in roleAffinity', () => {
    const result = validateIdentityManifest({ ...valid, roleAffinity: ['wizard'] }, 'foo')
    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.errors.some((e) => e.field === 'roleAffinity[0]'))
    }
  })

  it('accepts all valid role values', () => {
    const roles = ['planner', 'builder', 'explorer', 'general', 'reviewer']
    for (const role of roles) {
      const result = validateIdentityManifest({ ...valid, roleAffinity: [role] }, 'foo')
      assert.strictEqual(result.ok, true, `expected role '${role}' to be valid`)
    }
  })
})
