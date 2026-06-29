import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { Wire } from '@/wire/wire.js'

describe('Wire (top-level bootstrap)', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = join(tmpdir(), `wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('produces a sessionId and a config service', () => {
    const wire = new Wire()

    assert.ok(wire.sessionId)
    assert.match(wire.sessionId, /^\d{8}-\d{6}$/)
    assert.ok(wire.config)
  })

  it('createLoop() returns a StepLoop instance with an execute method', () => {
    const wire = new Wire()
    const loop = wire.createLoop()

    assert.ok(loop)
    assert.strictEqual(typeof loop.execute, 'function')
  })

  it('honors a custom configPath when provided', () => {
    const wire = new Wire({ configPath: join(rootDir, 'missing.json') })
    assert.ok(wire.config)
  })
})
