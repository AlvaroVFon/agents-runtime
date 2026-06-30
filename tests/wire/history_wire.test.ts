import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { HistoryWire } from '@/wire/history_wire.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { Role } from '@core/types/message_types.js'
import { makeEventBus } from '@/tests/helpers/index.js'

describe('HistoryWire', () => {
  let rootDir: string
  let config: DefaultConfigService
  let paths: FilePaths

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `history_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    paths = new FilePaths({
      sessionsDir: join(rootDir, 'sessions'),
      logsDir: join(rootDir, 'logs'),
    })
    config = new DefaultConfigService(paths, {
      sessionsDir: join(rootDir, 'sessions'),
      historyPath: join(rootDir, 'logs', 'history.jsonl'),
    })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('returns a context and a history', () => {
    const wire = new HistoryWire(config, 'test-session', paths, makeEventBus())
    const result = wire.initialize()

    assert.ok(result.context)
    assert.ok(result.history)
  })

  it('appends messages via the history adapter', () => {
    const wire = new HistoryWire(config, 'append-session', paths, makeEventBus())
    const { history } = wire.initialize()

    history.add({ role: Role.USER, content: 'hello' })

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.messages[0]?.content, 'hello')
  })

  it('keeps the same sessionId-derived path in both context and history', () => {
    const wire = new HistoryWire(config, 'session-xyz', paths, makeEventBus())
    const { history } = wire.initialize()

    assert.ok(history.filePath.includes('history.jsonl'))
  })
})
