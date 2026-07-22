import { describe, it, afterEach, mock } from 'node:test'
import assert from 'node:assert'

import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import { AnsiColorizer } from '@adapters/logger/adapters/ansi_colorizer.js'

describe('ConsoleLogger', () => {
  afterEach(() => {
    mock.reset()
  })

  it('logs debug with correct format', () => {
    mock.method(console, 'debug')
    const log = new ConsoleLogger('test', false, new AnsiColorizer(false))

    log.debug('hello')

    const call = console.debug as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    assert.strictEqual(call.mock.calls.length, 1)
    const [message] = call.mock.calls[0]!.arguments
    assert.match(message as string, /\[\d{4}-\d{2}-\d{2}T.*\] \[DEBUG\] \[test\] hello/)
  })

  it('logs info with correct format', () => {
    mock.method(console, 'info')
    const log = new ConsoleLogger('test', false, new AnsiColorizer(false))

    log.info('hello')

    const call = console.info as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    const [message] = call.mock.calls[0]!.arguments
    assert.match(message as string, /\[INFO\]/)
  })

  it('logs warn with correct format', () => {
    mock.method(console, 'warn')
    const log = new ConsoleLogger('test', false, new AnsiColorizer(false))

    log.warn('hello')

    const call = console.warn as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    const [message] = call.mock.calls[0]!.arguments
    assert.match(message as string, /\[WARN\]/)
  })

  it('logs error with correct format', () => {
    mock.method(console, 'error')
    const log = new ConsoleLogger('test', false, new AnsiColorizer(false))

    log.error('hello')

    const call = console.error as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    const [message] = call.mock.calls[0]!.arguments
    assert.match(message as string, /\[ERROR\]/)
  })

  it('passes extra args to console', () => {
    mock.method(console, 'info')
    const log = new ConsoleLogger('test', false, new AnsiColorizer(false))

    log.info('count', 42, { key: 'value' })

    const call = console.info as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    const [, ...args] = call.mock.calls[0]!.arguments
    assert.deepStrictEqual(args, [42, { key: 'value' }])
  })

  it('uses root module by default', () => {
    mock.method(console, 'info')
    const log = new ConsoleLogger('root', false, new AnsiColorizer(false))

    log.info('msg')

    const call = console.info as unknown as {
      mock: { calls: { arguments: unknown[] }[] }
    }
    const [message] = call.mock.calls[0]!.arguments
    assert.match(message as string, /\[root\]/)
  })

  describe('silent mode', () => {
    it('does not call any console method', () => {
      mock.method(console, 'debug')
      mock.method(console, 'info')
      mock.method(console, 'warn')
      mock.method(console, 'error')
      const log = new ConsoleLogger('test', true)

      log.debug('debug')
      log.info('info')
      log.warn('warn')
      log.error('error')

      assert.strictEqual(
        (console.debug as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
        0,
      )
      assert.strictEqual(
        (console.info as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
        0,
      )
      assert.strictEqual(
        (console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
        0,
      )
      assert.strictEqual(
        (console.error as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
        0,
      )
    })

    it('propagates silent to child loggers', () => {
      mock.method(console, 'info')
      const parent = new ConsoleLogger('parent', true)
      const child = parent.child('child')

      child.info('msg')

      assert.strictEqual(
        (console.info as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
        0,
      )
    })
  })

  describe('child()', () => {
    it('creates scoped logger with nested module', () => {
      mock.method(console, 'info')
      const parent = new ConsoleLogger('parent')
      const child = parent.child('child')

      child.info('msg')

      const call = console.info as unknown as {
        mock: { calls: { arguments: unknown[] }[] }
      }
      const [message] = call.mock.calls[0]!.arguments
      assert.match(message as string, /\[parent:child\]/)
    })

    it('returns a Logger instance', () => {
      const log = new ConsoleLogger('app')
      const child = log.child('tools')

      assert.ok(typeof child.info === 'function')
      assert.ok(typeof child.debug === 'function')
    })
  })

  describe('colorizer', () => {
    it('wraps segments in ANSI when colorizer is enabled', () => {
      mock.method(console, 'info')
      const log = new ConsoleLogger('agent', false, new AnsiColorizer(true))

      log.info('hello')

      const call = console.info as unknown as {
        mock: { calls: { arguments: unknown[] }[] }
      }
      assert.strictEqual(call.mock.calls.length, 1)
      const message = call.mock.calls[0]!.arguments[0] as string
      const ESC = String.fromCharCode(0x1b)
      assert.ok(message.includes(`${ESC}[38;5;80m[INFO]${ESC}[0m`))
      assert.ok(message.includes(`${ESC}[2m${ESC}[38;5;147m[agent]${ESC}[0m`))
    })
  })
})
