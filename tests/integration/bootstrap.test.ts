import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { Wire } from '@/wire/wire.js'

describe('bootstrap smoke test', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = join(tmpdir(), `bootstrap_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('Wire bootstrap creates a unique sessionId, config, and a usable StepLoop', () => {
    const wire = new Wire()

    assert.ok(wire.sessionId)
    assert.match(wire.sessionId, /^\d{8}-\d{6}$/)
    assert.ok(wire.config)
    assert.strictEqual(typeof wire.config.get('defaultModelId'), 'string')

    const loop = wire.createLoop()
    assert.ok(loop)
    assert.strictEqual(typeof loop.execute, 'function')
  })

  it('two Wire instances produce sessionIds that are timestamp-derived', async () => {
    const a = new Wire()
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const b = new Wire()
    assert.notStrictEqual(a.sessionId, b.sessionId)
  })

  it('createLoop() returns a new StepLoop instance on every call', () => {
    const wire = new Wire()
    const loopA = wire.createLoop()
    const loopB = wire.createLoop()
    assert.notStrictEqual(loopA, loopB)
  })
})
