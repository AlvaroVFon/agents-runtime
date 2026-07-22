import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { readFileSync, unlinkSync, rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

import { JsonlLogger } from '@adapters/logger/adapters/jsonl_logger.js'

function tmpPath(): string {
  return resolve(
    tmpdir(),
    `jsonl-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jsonl`,
  )
}

describe('JsonlLogger', () => {
  let filePath: string

  beforeEach(() => {
    filePath = tmpPath()
  })

  afterEach(() => {
    if (existsSync(filePath)) {
      unlinkSync(filePath)
    }
  })

  it('writes a JSON line for each log call', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('hello')
    await log.close()

    const lines = readFileSync(filePath, 'utf-8').trim().split('\n')
    assert.strictEqual(lines.length, 1)
  })

  it('uses module root by default', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.module, 'root')
  })

  it('sets the module in the entry', async () => {
    const log = new JsonlLogger({ filePath, module: 'my-module' })
    log.info('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.module, 'my-module')
  })

  it('sets level to uppercase', async () => {
    const log = new JsonlLogger({ filePath })
    log.debug('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.level, 'DEBUG')
  })

  it('includes timestamp', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.ok(typeof entry.timestamp === 'string')
    assert.match(entry.timestamp!, /\d{4}-\d{2}-\d{2}T/)
  })

  it('includes message', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('custom message')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.message, 'custom message')
  })

  it('includes session when provided', async () => {
    const log = new JsonlLogger({ filePath, sessionId: 'abc-123' })
    log.info('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.session, 'abc-123')
  })

  it('omits session when not provided', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('test')
    await log.close()

    const entry = parseLastLine(filePath)
    assert.strictEqual(entry.session, undefined)
  })

  it('includes args when provided', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('test', 42, { key: 'val' })
    await log.close()

    const entry = parseLastLine(filePath)
    assert.deepStrictEqual(entry.args, [42, { key: 'val' }])
  })

  it('writes multiple lines for multiple calls', async () => {
    const log = new JsonlLogger({ filePath })
    log.info('first')
    log.warn('second')
    log.error('third')
    await log.close()

    const lines = readFileSync(filePath, 'utf-8').trim().split('\n')
    assert.strictEqual(lines.length, 3)

    const entries = lines.map((l) => JSON.parse(l))
    assert.strictEqual(entries[0]!.message, 'first')
    assert.strictEqual(entries[1]!.message, 'second')
    assert.strictEqual(entries[2]!.message, 'third')
  })

  describe('child()', () => {
    it('creates scoped logger with nested module', async () => {
      const log = new JsonlLogger({ filePath, module: 'parent' })
      const child = log.child('tools') as JsonlLogger
      child.info('test')
      await child.close()

      const entry = parseLastLine(filePath)
      assert.strictEqual(entry.module, 'parent:tools')
    })

    it('writes to the same file', async () => {
      const log = new JsonlLogger({ filePath })
      const child = log.child('tools') as JsonlLogger
      child.info('child msg')
      log.info('parent msg')
      await child.close()
      await log.close()

      const lines = readFileSync(filePath, 'utf-8').trim().split('\n')
      assert.strictEqual(lines.length, 2)
    })
  })

  describe('session directory creation', () => {
    const sessionDir = resolve('logs/session_integration_test')

    afterEach(() => {
      if (existsSync(sessionDir)) {
        rmSync(sessionDir, { recursive: true, force: true })
      }
    })

    it('creates session directory and writes events.jsonl', async () => {
      const log = new JsonlLogger({ sessionId: 'integration_test' })
      log.info('session test')
      await log.close()

      const sessionFile = resolve('logs/session_integration_test/events.jsonl')
      assert.ok(existsSync(sessionFile), 'session file should exist')

      const entry = parseLastLine(sessionFile)
      assert.strictEqual(entry.session, 'integration_test')
    })
  })

  describe('silent mode', () => {
    it('does not create a file when silent', async () => {
      const log = new JsonlLogger({ filePath, silent: true })
      log.debug('debug')
      log.info('info')
      log.warn('warn')
      log.error('error')
      await log.close()

      assert.strictEqual(existsSync(filePath), false)
    })

    it('propagates silent to child loggers', async () => {
      const parent = new JsonlLogger({ filePath, silent: true })
      const child = parent.child('sub') as JsonlLogger
      child.info('msg')
      await child.close()

      assert.strictEqual(existsSync(filePath), false)
    })
  })

  describe('close()', () => {
    it('does not throw when called twice', async () => {
      const log = new JsonlLogger({ filePath })
      log.info('test')
      await log.close()
      await log.close() // second call should be harmless
    })
  })

  describe('ANSI output (regression pin)', () => {
    it('never emits ANSI escape', async () => {
      const log = new JsonlLogger({ filePath })
      log.debug('d-msg')
      log.info('i-msg')
      log.warn('w-msg')
      log.error('e-msg')
      await log.close()

      const lines = readFileSync(filePath, 'utf-8').trim().split('\n')
      assert.strictEqual(lines.length, 4)
      const ESC = String.fromCharCode(0x1b)
      for (const line of lines) {
        assert.ok(!line.includes(ESC), `line must not contain ANSI ESC: ${line}`)
      }
    })
  })
})

function parseLastLine(filePath: string): Record<string, unknown> {
  const content = readFileSync(filePath, 'utf-8').trim()
  const lines = content.split('\n')
  return JSON.parse(lines[lines.length - 1]!)
}
