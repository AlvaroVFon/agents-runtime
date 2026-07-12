import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { access, mkdir, rm, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

import { HistoryWire } from '@/wire/history_wire.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { Role } from '@core/types/message_types.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import { makeEventBus } from '@/tests/helpers/index.js'

describe('HistoryWire', () => {
  let rootDir: string
  let paths: FilePaths

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `history_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    paths = new FilePaths({
      sessionsDir: join(rootDir, 'sessions'),
    })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('returns a context and a history', () => {
    const wire = new HistoryWire('test-session', paths, makeEventBus(), new ConsoleLogger('test'))
    const result = wire.initialize()

    assert.ok(result.context)
    assert.ok(result.history)
  })

  it('appends messages via the history adapter', () => {
    const wire = new HistoryWire('append-session', paths, makeEventBus(), new ConsoleLogger('test'))
    const { history } = wire.initialize()

    history.add({ role: Role.USER, content: 'hello' })

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.messages[0]?.content, 'hello')
  })

  it('writes to <sessionsDir>/history/<sessionId>.jsonl', async () => {
    const wire = new HistoryWire('session-xyz', paths, makeEventBus(), new ConsoleLogger('test'))
    const { history } = wire.initialize()
    history.add({ role: Role.USER, content: 'test' })
    await history.close()

    const expected = resolve(paths.sessionsDir, 'history', 'session-xyz.jsonl')
    await access(expected)
    await unlink(expected).catch(() => {})
  })
})
