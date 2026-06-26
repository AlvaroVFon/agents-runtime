import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { ListDirTool } from '@/adapters/tools/system/list_dir.tool.js'

describe('ListDirTool', () => {
  const tool = new ListDirTool()
  let dir: string

  beforeEach(async () => {
    dir = join(tmpdir(), `list_dir_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(dir, { recursive: true })
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, 'list_dir')
      assert.ok(tool.description.length > 0)
      assert.deepStrictEqual(tool.parameters, {
        properties: {
          path: { type: 'string', description: tool.parameters.properties['path']!.description },
        },
        required: ['path'],
      })
    })
  })

  describe('validate', () => {
    it('returns ok with typed args when path is a non-empty string', () => {
      const result = tool.validate({ path: '/tmp' })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.args, { path: '/tmp' })
      }
    })

    it('returns error when path is missing', () => {
      const result = tool.validate({})

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.strictEqual(result.error, '"path" must be a non-empty string')
      }
    })

    it('returns error when path is not a string', () => {
      const result = tool.validate({ path: 123 })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when path is an empty string', () => {
      const result = tool.validate({ path: '' })

      assert.strictEqual(result.ok, false)
    })
  })

  describe('execute', () => {
    it('lists the files in a directory joined by newlines', async () => {
      await writeFile(join(dir, 'a.txt'), 'a', 'utf-8')
      await writeFile(join(dir, 'b.txt'), 'b', 'utf-8')

      const result = await tool.execute({ path: dir }, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      const entries = result.output.split('\n').sort()
      assert.deepStrictEqual(entries, ['a.txt', 'b.txt'])
    })

    it('returns an empty string for an empty directory', async () => {
      const result = await tool.execute({ path: dir }, 'call_2')

      assert.strictEqual(result.toolCallId, 'call_2')
      assert.strictEqual(result.output, '')
    })

    it('returns an error prefixed string when the directory does not exist', async () => {
      const missing = join(dir, 'does_not_exist')

      const result = await tool.execute({ path: missing }, 'call_3')

      assert.strictEqual(result.toolCallId, 'call_3')
      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes('ENOENT'))
    })

    it('returns an error when path is missing', async () => {
      const result = await tool.execute({}, 'call_4')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when path is not a string', async () => {
      const result = await tool.execute({ path: 123 }, 'call_5')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when path is an empty string', async () => {
      const result = await tool.execute({ path: '' }, 'call_6')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })
  })
})
