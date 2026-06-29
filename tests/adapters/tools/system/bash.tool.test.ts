import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { BashTool } from '@/adapters/tools/system/bash.tool.js'

describe('BashTool', () => {
  const tool = new BashTool()
  let dir: string

  beforeEach(async () => {
    dir = join(tmpdir(), `bash_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(dir, { recursive: true })
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, 'bash')
      assert.ok(tool.description.length > 0)
      assert.deepStrictEqual(tool.parameters.required, ['command'])
      assert.ok(tool.parameters.properties['command'])
      assert.ok(tool.parameters.properties['cwd'])
      assert.ok(tool.parameters.properties['timeout_ms'])
      assert.strictEqual(tool.parameters.properties['timeout_ms']!.default, 30_000)
    })
  })

  describe('parse', () => {
    it('returns ok with typed args when all required fields are present', () => {
      const result = tool.parse({ command: 'echo hi', cwd: dir, timeout_ms: 5000 })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.args, {
          command: 'echo hi',
          cwd: dir,
          timeout_ms: 5000,
        })
      }
    })

    it('applies default cwd and timeout_ms when omitted', () => {
      const result = tool.parse({ command: 'echo hi' })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.args.command, 'echo hi')
        assert.strictEqual(result.args.cwd, process.cwd())
        assert.strictEqual(result.args.timeout_ms, 30_000)
      }
    })

    it('returns error when command is missing', () => {
      const result = tool.parse({})

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.strictEqual(result.error, '"command" must be a non-empty string')
      }
    })

    it('returns error when command is not a string', () => {
      const result = tool.parse({ command: 123 })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when command is an empty string', () => {
      const result = tool.parse({ command: '' })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when cwd is not a string', () => {
      const result = tool.parse({ command: 'echo hi', cwd: 123 })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when cwd is an empty string', () => {
      const result = tool.parse({ command: 'echo hi', cwd: '' })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when timeout_ms is not a number', () => {
      const result = tool.parse({ command: 'echo hi', timeout_ms: 'fast' })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when timeout_ms is negative', () => {
      const result = tool.parse({ command: 'echo hi', timeout_ms: -1 })

      assert.strictEqual(result.ok, false)
    })

    it('returns error when timeout_ms exceeds maximum', () => {
      const result = tool.parse({ command: 'echo hi', timeout_ms: 999_999 })

      assert.strictEqual(result.ok, false)
    })
  })

  describe('execute', () => {
    it('runs a command and returns stdout with exit code 0', async () => {
      const result = await tool.execute({ command: 'echo hello' }, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      const parsed = JSON.parse(result.output)
      assert.strictEqual(parsed.stdout, 'hello\n')
      assert.strictEqual(parsed.exitCode, 0)
    })

    it('returns JSON with non-zero exit code on failure (not Error string)', async () => {
      const result = await tool.execute({ command: 'node -e "process.exit(2)"' }, 'call_2')

      assert.strictEqual(result.toolCallId, 'call_2')
      const parsed = JSON.parse(result.output)
      assert.strictEqual(parsed.exitCode, 2)
    })

    it('captures stderr separately from stdout', async () => {
      const result = await tool.execute({ command: 'node -e "console.error(\'oops\')"' }, 'call_3')

      const parsed = JSON.parse(result.output)
      assert.strictEqual(parsed.stderr, 'oops\n')
      assert.strictEqual(parsed.exitCode, 0)
    })

    it('uses the provided cwd', async () => {
      const result = await tool.execute({ command: 'pwd', cwd: dir }, 'call_4')

      const parsed = JSON.parse(result.output)
      assert.ok(parsed.stdout.includes(dir))
    })

    it('times out and returns an Error string', async () => {
      const result = await tool.execute({ command: 'sleep 5', timeout_ms: 200 }, 'call_5')

      assert.ok(result.output.startsWith('Error: '))
      assert.ok(result.output.includes('timed out'))
    })

    it('returns JSON with exit 127 when command is not found', async () => {
      const result = await tool.execute({ command: 'command-that-does-not-exist-xyz123' }, 'call_6')

      const parsed = JSON.parse(result.output)
      assert.strictEqual(parsed.exitCode, 127)
    })

    it('returns Error when cwd does not exist (spawn failure)', async () => {
      const result = await tool.execute(
        { command: 'echo hi', cwd: '/this/path/does/not/exist/xyz123' },
        'call_spawn',
      )

      assert.ok(result.output.startsWith('Error: '))
    })

    it('returns Error when command is missing', async () => {
      const result = await tool.execute({}, 'call_7')

      assert.strictEqual(result.output, 'Error: "command" must be a non-empty string')
    })

    it('returns Error when command is not a string', async () => {
      const result = await tool.execute({ command: 123 }, 'call_8')

      assert.strictEqual(result.output, 'Error: "command" must be a non-empty string')
    })

    it('returns Error when command is empty', async () => {
      const result = await tool.execute({ command: '' }, 'call_9')

      assert.strictEqual(result.output, 'Error: "command" must be a non-empty string')
    })

    it('returns Error when cwd is empty', async () => {
      const result = await tool.execute({ command: 'pwd', cwd: '' }, 'call_10')

      assert.strictEqual(result.output, 'Error: "cwd" must be a non-empty string')
    })

    it('returns Error when timeout_ms is not a number', async () => {
      const result = await tool.execute({ command: 'echo hi', timeout_ms: 'fast' }, 'call_11')

      assert.strictEqual(result.output, 'Error: "timeout_ms" must be a positive finite number')
    })

    it('returns Error when timeout_ms is negative', async () => {
      const result = await tool.execute({ command: 'echo hi', timeout_ms: -1 }, 'call_12')

      assert.strictEqual(result.output, 'Error: "timeout_ms" must be a positive finite number')
    })

    it('returns Error when timeout_ms exceeds maximum', async () => {
      const result = await tool.execute({ command: 'echo hi', timeout_ms: 999_999 }, 'call_13')

      assert.ok(result.output.includes('must be <='))
    })
  })

  describe('abortSignal propagation', () => {
    it('aborts a long-running command when the external signal fires', async () => {
      const controller = new AbortController()
      const promise = tool.execute({ command: 'sleep 30' }, 'call_abort_1', controller.signal)
      setTimeout(() => controller.abort(), 50)
      const result = await promise

      assert.ok(result.output.startsWith('Error:'), `unexpected output: ${result.output}`)
    })

    it('honors the internal timeout when no external signal is provided', async () => {
      const result = await tool.execute({ command: 'sleep 5', timeout_ms: 200 }, 'call_abort_2')

      assert.ok(result.output.startsWith('Error:'))
      assert.ok(result.output.includes('timed out'))
    })

    it('wins whichever signal fires first (internal timeout)', async () => {
      const result = await tool.execute(
        { command: 'sleep 5', timeout_ms: 200 },
        'call_abort_3',
        new AbortController().signal,
      )

      assert.ok(result.output.includes('timed out'))
    })

    it('wins whichever signal fires first (external abort)', async () => {
      const controller = new AbortController()
      const promise = tool.execute(
        { command: 'sleep 30', timeout_ms: 30_000 },
        'call_abort_4',
        controller.signal,
      )
      setTimeout(() => controller.abort(), 50)
      const result = await promise

      assert.ok(result.output.startsWith('Error:'))
    })
  })
})
