import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { writeFile, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { ReadFileTool } from '@/adapters/tools/system/read_file.tool.js'

describe('ReadFileTool', () => {
  const tool = new ReadFileTool()
  let dir: string
  let file: string

  beforeEach(async () => {
    dir = join(tmpdir(), `read_file_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(dir, { recursive: true })
    file = join(dir, 'sample.txt')
    await writeFile(file, 'hello world\nline two\n', 'utf-8')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, 'read_file')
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
      const result = tool.validate({ path: '/tmp/foo.txt' })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.args, { path: '/tmp/foo.txt' })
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
    it('reads a text file and returns its contents', async () => {
      const result = await tool.execute({ path: file }, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      assert.strictEqual(result.output, 'hello world\nline two\n')
    })

    it('returns an error prefixed string when the file does not exist', async () => {
      const missing = join(dir, 'does_not_exist.txt')
      const result = await tool.execute({ path: missing }, 'call_2')

      assert.strictEqual(result.toolCallId, 'call_2')
      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes('ENOENT'))
    })

    it('returns an error when path is missing', async () => {
      const result = await tool.execute({}, 'call_3')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when path is not a string', async () => {
      const result = await tool.execute({ path: 123 }, 'call_4')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when path is an empty string', async () => {
      const result = await tool.execute({ path: '' }, 'call_5')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })
  })
})
