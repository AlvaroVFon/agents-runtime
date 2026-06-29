import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { IdentityFileSystem } from '@/adapters/identities/identity_filesystem.js'

describe('IdentityFileSystem', () => {
  let rootDir: string
  const fs = new IdentityFileSystem()

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `identity_fs_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  describe('listDirectories', () => {
    it('returns sorted subdirectory names, excluding hidden and files', async () => {
      await mkdir(join(rootDir, 'a-dir'), { recursive: true })
      await mkdir(join(rootDir, 'b-dir'), { recursive: true })
      await mkdir(join(rootDir, '.hidden'), { recursive: true })
      await writeFile(join(rootDir, 'stray.txt'), 'x', 'utf-8')

      const names = await fs.listDirectories(rootDir)

      assert.deepStrictEqual(names, ['a-dir', 'b-dir'])
    })

    it('returns an empty array when the directory has no subdirectories', async () => {
      const names = await fs.listDirectories(rootDir)
      assert.deepStrictEqual(names, [])
    })

    it('throws when the directory does not exist', async () => {
      await assert.rejects(
        () => fs.listDirectories(join(rootDir, 'missing')),
        /Cannot read directory/,
      )
    })
  })

  describe('listMarkdownFiles', () => {
    it('returns sorted .md filenames, excluding non-md files and subdirectories', async () => {
      await writeFile(join(rootDir, 'a.md'), 'x', 'utf-8')
      await writeFile(join(rootDir, 'b.md'), 'y', 'utf-8')
      await writeFile(join(rootDir, 'notes.txt'), 'ignore', 'utf-8')
      await mkdir(join(rootDir, 'c.md'), { recursive: true })

      const names = await fs.listMarkdownFiles(rootDir)

      assert.deepStrictEqual(names, ['a.md', 'b.md'])
    })

    it('returns an empty array when the directory has no markdown files', async () => {
      await writeFile(join(rootDir, 'a.txt'), 'x', 'utf-8')

      const names = await fs.listMarkdownFiles(rootDir)

      assert.deepStrictEqual(names, [])
    })

    it('throws when the directory does not exist', async () => {
      await assert.rejects(
        () => fs.listMarkdownFiles(join(rootDir, 'missing')),
        /Cannot read directory/,
      )
    })
  })

  describe('readTextFile', () => {
    it('returns the file content as a string', async () => {
      await writeFile(join(rootDir, 'note.md'), 'hello world', 'utf-8')

      const content = await fs.readTextFile(join(rootDir, 'note.md'))

      assert.strictEqual(content, 'hello world')
    })

    it('throws a wrapped error when the file does not exist', async () => {
      await assert.rejects(() => fs.readTextFile(join(rootDir, 'ghost.md')), /Cannot read file/)
    })

    it('throws a wrapped error when the path is a directory', async () => {
      await mkdir(join(rootDir, 'a-dir'), { recursive: true })

      await assert.rejects(() => fs.readTextFile(join(rootDir, 'a-dir')), /Cannot read file/)
    })
  })

  describe('exists', () => {
    it('returns true for an existing file', async () => {
      await writeFile(join(rootDir, 'present.md'), 'x', 'utf-8')

      assert.strictEqual(await fs.exists(join(rootDir, 'present.md')), true)
    })

    it('returns true for an existing directory', async () => {
      await mkdir(join(rootDir, 'a-dir'), { recursive: true })

      assert.strictEqual(await fs.exists(join(rootDir, 'a-dir')), true)
    })

    it('returns false for a missing path', async () => {
      assert.strictEqual(await fs.exists(join(rootDir, 'ghost')), false)
    })
  })
})
