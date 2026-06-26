import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { WriteFileTool } from '@/adapters/tools/system/write_file.tool.js'

describe('WriteFileTool', () => {
  const tool = new WriteFileTool()
  let dir: string

  beforeEach(async () => {
    dir = join(tmpdir(), `write_file_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(dir, { recursive: true })
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, 'write_file')
      assert.ok(tool.description.length > 0)
      assert.deepStrictEqual(tool.parameters, {
        properties: {
          path: { type: 'string', description: tool.parameters.properties['path']!.description },
          content: {
            type: 'string',
            description: tool.parameters.properties['content']!.description,
          },
        },
        required: ['path', 'content'],
      })
    })
  })

  describe('validate', () => {
    it('returns ok with typed args when path and content are valid', () => {
      const result = tool.validate({ path: '/tmp/foo.txt', content: 'hello' })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.args, { path: '/tmp/foo.txt', content: 'hello' })
      }
    })

    it('returns ok when content is an empty string', () => {
      const result = tool.validate({ path: '/tmp/foo.txt', content: '' })

      assert.strictEqual(result.ok, true)
    })

    it('returns error when path is missing', () => {
      const result = tool.validate({ content: 'x' })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.strictEqual(result.error, '"path" must be a non-empty string')
      }
    })

    it('returns error when content is missing', () => {
      const result = tool.validate({ path: '/tmp/foo.txt' })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.strictEqual(result.error, '"content" must be a string')
      }
    })

    it('returns error when path is not a string', () => {
      const result = tool.validate({ path: 123, content: 'x' })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when content is not a string', () => {
      const result = tool.validate({ path: '/tmp/foo.txt', content: 42 })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when path is an empty string', () => {
      const result = tool.validate({ path: '', content: 'x' })

      assert.strictEqual(result.ok, false)
    })
  })

  describe('execute', () => {
    it('writes content to a new file', async () => {
      const file = join(dir, 'out.txt')

      const result = await tool.execute({ path: file, content: 'hello\nworld\n' }, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      const onDisk = await readFile(file, 'utf-8')
      assert.strictEqual(onDisk, 'hello\nworld\n')
      assert.ok(result.output.includes(file))
    })

    it('overwrites an existing file', async () => {
      const file = join(dir, 'out.txt')
      await writeFile(file, 'old content', 'utf-8')

      await tool.execute({ path: file, content: 'new content' }, 'call_2')

      const onDisk = await readFile(file, 'utf-8')
      assert.strictEqual(onDisk, 'new content')
    })

    it('writes an empty content as an empty file', async () => {
      const file = join(dir, 'empty.txt')

      await tool.execute({ path: file, content: '' }, 'call_3')

      const onDisk = await readFile(file, 'utf-8')
      assert.strictEqual(onDisk, '')
    })

    it('returns an error prefixed string when the directory does not exist', async () => {
      const missing = join(dir, 'does_not_exist', 'out.txt')

      const result = await tool.execute({ path: missing, content: 'x' }, 'call_4')

      assert.strictEqual(result.toolCallId, 'call_4')
      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes('ENOENT'))
    })

    it('returns an error when path is missing', async () => {
      const result = await tool.execute({ content: 'x' }, 'call_5')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when content is missing', async () => {
      const result = await tool.execute({ path: join(dir, 'out.txt') }, 'call_6')

      assert.strictEqual(result.output, 'Error: "content" must be a string')
    })

    it('returns an error when path is not a string', async () => {
      const result = await tool.execute({ path: 123, content: 'x' }, 'call_7')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })

    it('returns an error when content is not a string', async () => {
      const result = await tool.execute({ path: join(dir, 'out.txt'), content: 42 }, 'call_8')

      assert.strictEqual(result.output, 'Error: "content" must be a string')
    })

    it('returns an error when path is an empty string', async () => {
      const result = await tool.execute({ path: '', content: 'x' }, 'call_9')

      assert.strictEqual(result.output, 'Error: "path" must be a non-empty string')
    })
  })
})
