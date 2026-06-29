import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { SessionWire } from '@/wire/session.wire.js'
import { DefaultConfigService } from '@/adapters/config/config_service.adapter.js'

describe('SessionWire', () => {
  let rootDir: string
  let config: DefaultConfigService

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `session_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    config = new DefaultConfigService({ sessionsDir: join(rootDir, 'sessions') })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('returns a sessionId and the configured sessionDir', () => {
    const wire = new SessionWire(config)
    const { sessionId, sessionDir } = wire.initialize()

    assert.strictEqual(typeof sessionId, 'string')
    assert.ok(sessionId.length > 0)
    assert.strictEqual(sessionDir, join(rootDir, 'sessions'))
  })

  it('sessionId matches the timestamp pattern YYYYMMDD-HHMMSS', () => {
    const wire = new SessionWire(config)
    const { sessionId } = wire.initialize()
    assert.match(sessionId, /^\d{8}-\d{6}$/)
  })
})
