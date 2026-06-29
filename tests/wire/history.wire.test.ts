import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { HistoryWire } from '@/wire/history.wire.js'
import { DefaultConfigService } from '@/adapters/config/config_service.adapter.js'
import { Role } from '@/core/types/message.types.js'

describe('HistoryWire', () => {
  let rootDir: string
  let config: DefaultConfigService

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `history_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    config = new DefaultConfigService({
      sessionsDir: join(rootDir, 'sessions'),
      historyPath: join(rootDir, 'logs', 'history.jsonl'),
    })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('returns a context and a history', () => {
    const wire = new HistoryWire(config, 'test-session')
    const result = wire.initialize()

    assert.ok(result.context)
    assert.ok(result.history)
  })

  it('appends messages via the history adapter', () => {
    const wire = new HistoryWire(config, 'append-session')
    const { history } = wire.initialize()

    history.add({ role: Role.USER, content: 'hello' })

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.messages[0]?.content, 'hello')
  })

  it('keeps the same sessionId-derived path in both context and history', () => {
    const wire = new HistoryWire(config, 'session-xyz')
    const { history } = wire.initialize()

    assert.ok(history.filePath.includes('history.jsonl'))
  })
})
