import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert'

import { ConsoleEventSubscriber } from '@adapters/events/subscribers/console_event_subscriber.js'
import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { EventType } from '@core/events/types.js'
import type { Logger } from '@core/logger/logger_interface.js'

type LogCall = { level: 'debug' | 'info' | 'warn' | 'error'; message: string }

const ESC = '\x1b'
const ANSI_RE = new RegExp(`${ESC}\\[[0-9;]*m`, 'g')

function stripAnsi(s: string): string {
  return s.replace(ANSI_RE, '')
}

function makeMockLogger(): { logger: Logger; calls: LogCall[] } {
  const calls: LogCall[] = []
  const record = (level: LogCall['level']) => (message: string) => {
    calls.push({ level, message })
  }
  const logger: Logger = {
    debug: mock.fn(record('debug')),
    info: mock.fn(record('info')),
    warn: mock.fn(record('warn')),
    error: mock.fn(record('error')),
    child: () => logger,
  }
  return { logger, calls }
}

describe('ConsoleEventSubscriber', () => {
  let bus: EventBusAdapter
  let logger: Logger
  let calls: LogCall[]

  function buildSubscriber(): ConsoleEventSubscriber {
    return new ConsoleEventSubscriber(bus, logger)
  }

  function infoCalls(): string[] {
    return calls.filter((c) => c.level === 'info').map((c) => stripAnsi(c.message))
  }

  function firstInfo(): string {
    const msg = infoCalls()[0]
    assert.ok(msg, 'expected at least one info log call')
    return msg
  }

  beforeEach(() => {
    const mockLogger = makeMockLogger()
    logger = mockLogger.logger
    calls = mockLogger.calls
    bus = new EventBusAdapter({ logger })
  })

  afterEach(() => {
    mock.reset()
  })

  it('logs runtime:start on emit', () => {
    buildSubscriber()

    bus.emit(EventType.RUNTIME_START, { agentName: 'planner' })

    const msg = firstInfo()
    assert.ok(msg.includes('▶ runtime:start'))
    assert.ok(msg.includes('planner'))
  })

  it('logs agent:step with iteration, action, and agent name', () => {
    buildSubscriber()

    bus.emit(EventType.AGENT_STEP, { step: 3, action: 'execute', agentName: 'builder' })

    const msg = firstInfo()
    assert.ok(msg.includes('agent:step'))
    assert.ok(msg.includes('#3'))
    assert.ok(msg.includes('execute'))
    assert.ok(msg.includes('builder'))
  })

  it('logs runtime:stop on emit', () => {
    buildSubscriber()

    bus.emit(EventType.RUNTIME_STOP)

    assert.ok(firstInfo().includes('■ runtime:stop'))
  })

  it('logs model:request with modelId', () => {
    buildSubscriber()

    bus.emit(EventType.MODEL_REQUEST, { modelId: 'llama3:latest' })

    const msg = firstInfo()
    assert.ok(msg.includes('model:request'))
    assert.ok(msg.includes('llama3:latest'))
  })

  it('logs model:response with duration', () => {
    buildSubscriber()

    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'llama3:latest',
      durationMs: 1234,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    })

    const msg = firstInfo()
    assert.ok(msg.includes('model:response'))
    assert.ok(msg.includes('1234ms'))
  })

  it('logs tool:start with tool name', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, { toolName: 'read_file', args: { path: '/tmp' } })

    const msg = firstInfo()
    assert.ok(msg.includes('tool:start'))
    assert.ok(msg.includes('read_file'))
    assert.ok(msg.includes('/tmp'))
  })

  it('logs tool:start with multiple args in order', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, {
      toolName: 'bash',
      args: { command: 'ls -la', timeout_ms: 30000, cwd: '/tmp' },
    })

    const msg = firstInfo()
    assert.ok(msg.includes('command='))
    assert.ok(msg.includes('timeout_ms='))
    assert.ok(msg.includes('cwd='))
    assert.ok(msg.includes('"ls -la"'))
    assert.ok(msg.includes('30000'))
  })

  it('logs tool:start with empty args as just the name', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, { toolName: 'list_dir', args: {} })

    const msg = firstInfo()
    assert.ok(msg.includes('list_dir'))
    assert.ok(!msg.includes('('))
  })

  it('truncates long string args to 77 chars + ellipsis', () => {
    buildSubscriber()

    const longString = 'x'.repeat(200)
    bus.emit(EventType.TOOL_START, {
      toolName: 'write_file',
      args: { path: '/tmp/out.txt', content: longString },
    })

    const msg = firstInfo()
    assert.ok(msg.includes('...'))
    assert.ok(!msg.includes('x'.repeat(200)))
  })

  it('summarizes array args as [N items]', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { tags: ['a', 'b', 'c', 'd'] },
    })

    const msg = firstInfo()
    assert.ok(msg.includes('[4 items]'))
    assert.ok(!msg.includes('"a"'))
  })

  it('summarizes object args as {N keys}', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { config: { a: 1, b: 2, c: 3 } },
    })

    assert.ok(firstInfo().includes('{3 keys}'))
  })

  it('handles null and undefined values in args', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { a: null, b: undefined },
    })

    const msg = firstInfo()
    assert.ok(msg.includes('a=null'))
    assert.ok(msg.includes('b=undefined'))
  })

  it('logs tool:complete with tool name and duration', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_COMPLETE, {
      toolName: 'bash',
      durationMs: 567,
      outputChars: 800,
      outputTokens: 200,
    })

    const msg = firstInfo()
    assert.ok(msg.includes('tool:complete'))
    assert.ok(msg.includes('bash'))
    assert.ok(msg.includes('567ms'))
  })

  it('logs tool:error with tool name and error message', () => {
    buildSubscriber()

    bus.emit(EventType.TOOL_ERROR, {
      toolName: 'write_file',
      error: new Error('permission denied'),
    })

    const msg = firstInfo()
    assert.ok(msg.includes('tool:error'))
    assert.ok(msg.includes('write_file'))
    assert.ok(msg.includes('permission denied'))
  })

  it('logs all events when multiple are emitted', () => {
    buildSubscriber()

    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.MODEL_REQUEST, { modelId: 'test' })
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'test',
      durationMs: 100,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    })

    assert.strictEqual(infoCalls().length, 3)
  })

  it('uses info level (not warn/error) for normal events', () => {
    buildSubscriber()

    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.RUNTIME_STOP)

    const nonInfo = calls.filter((c) => c.level !== 'info')
    assert.deepStrictEqual(nonInfo, [], 'No warn/error calls expected for normal events')
  })

  it('passes the bus through to the registry (events flow through)', () => {
    buildSubscriber()
    let received = 0
    bus.on(EventType.MODEL_REQUEST, () => {
      received++
    })

    bus.emit(EventType.MODEL_REQUEST, { modelId: 'test' })

    assert.strictEqual(
      received,
      1,
      'External subscribers still fire after ConsoleEventSubscriber attaches',
    )
  })
})
