import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert'

import { AutoColorizer } from '@core/logger/auto_colorizer.js'
import { AnsiColorizer } from '@adapters/logger/adapters/ansi_colorizer.js'
import { NoopColorizer } from '@adapters/logger/adapters/noop_colorizer.js'

type Tty = boolean | undefined
interface Snapshot {
  env: Record<string, string | undefined>
  tty: Tty
}

let snapshot: Snapshot | undefined

function withEnv(overrides: { env?: Record<string, string | undefined>; tty?: Tty }): void {
  snapshot ??= {
    env: {
      NO_COLOR: process.env.NO_COLOR,
      FORCE_COLOR: process.env.FORCE_COLOR,
      CI: process.env.CI,
      NODE_ENV: process.env.NODE_ENV,
    },
    tty: process.stdout.isTTY as Tty,
  }
  for (const [key, value] of Object.entries(overrides.env ?? {})) {
    if (value === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = value
    }
  }
  if (overrides.tty !== undefined) {
    Object.defineProperty(process.stdout, 'isTTY', {
      value: overrides.tty,
      configurable: true,
    })
  }
}

afterEach(() => {
  if (!snapshot) return
  for (const [key, value] of Object.entries(snapshot.env)) {
    if (value === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = value
    }
  }
  Object.defineProperty(process.stdout, 'isTTY', {
    value: snapshot.tty,
    configurable: true,
  })
  snapshot = undefined
})

describe('AutoColorizer.resolve()', () => {
  it('force: true returns an AnsiColorizer regardless of env', () => {
    withEnv({ env: { NO_COLOR: '1' }, tty: false })
    const c = AutoColorizer.resolve({ force: true })
    assert.ok(c instanceof AnsiColorizer)
    assert.strictEqual(c.enabled, true)
  })

  it('force: false returns a NoopColorizer regardless of env', () => {
    withEnv({ env: { FORCE_COLOR: '1' }, tty: true })
    const c = AutoColorizer.resolve({ force: false })
    assert.ok(c instanceof NoopColorizer)
    assert.strictEqual(c.enabled, false)
  })

  it('NO_COLOR set returns NoopColorizer even when isTTY is true', () => {
    withEnv({ env: { NO_COLOR: '1' }, tty: true })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof NoopColorizer)
    assert.strictEqual(c.enabled, false)
  })

  it('FORCE_COLOR set returns AnsiColorizer even when isTTY is false', () => {
    withEnv({ env: { FORCE_COLOR: '1' }, tty: false })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof AnsiColorizer)
    assert.strictEqual(c.enabled, true)
  })

  it('CI=true returns NoopColorizer when isTTY is true', () => {
    withEnv({ env: { CI: 'true' }, tty: true })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof NoopColorizer)
    assert.strictEqual(c.enabled, false)
  })

  it('NODE_ENV=test returns NoopColorizer even when isTTY is true', () => {
    withEnv({ env: { NODE_ENV: 'test' }, tty: true })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof NoopColorizer)
    assert.strictEqual(c.enabled, false)
  })

  it('isTTY=true with no env signals returns AnsiColorizer', () => {
    withEnv({
      env: { NO_COLOR: undefined, FORCE_COLOR: undefined, CI: undefined, NODE_ENV: undefined },
      tty: true,
    })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof AnsiColorizer)
    assert.strictEqual(c.enabled, true)
  })

  it('isTTY falsy with no env signals returns NoopColorizer', () => {
    withEnv({
      env: { NO_COLOR: undefined, FORCE_COLOR: undefined, CI: undefined, NODE_ENV: undefined },
      tty: false,
    })
    const c = AutoColorizer.resolve()
    assert.ok(c instanceof NoopColorizer)
    assert.strictEqual(c.enabled, false)
  })
})
