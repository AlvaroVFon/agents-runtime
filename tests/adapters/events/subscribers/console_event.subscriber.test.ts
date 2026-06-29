import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert'

import { ConsoleEventSubscriber } from '@/adapters/events/subscribers/console_event.subscriber.js'
import { EventBusAdapter } from '@/adapters/events/event_bus.adapter.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { EventType } from '@/core/events/types.js'

describe('ConsoleEventSubscriber', () => {
  let bus: EventBusAdapter

  beforeEach(() => {
    bus = new EventBusAdapter({ logger: new ConsoleLogger('test') })
  })

  afterEach(() => {
    mock.reset()
  })

  it('prints runtime:start on emit', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.RUNTIME_START, { agentName: 'planner' })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('▶ runtime:start'))
    assert.ok(msg.includes('planner'))
  })

  it('prints agent:step with iteration, action, and agent name', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.AGENT_STEP, { step: 3, action: 'execute', agentName: 'builder' })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('agent:step'))
    assert.ok(msg.includes('#3'))
    assert.ok(msg.includes('execute'))
    assert.ok(msg.includes('builder'))
  })

  it('prints runtime:stop on emit', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.RUNTIME_STOP)

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    assert.ok((call.mock.calls[0]!.arguments[0] as string).includes('■ runtime:stop'))
  })

  it('prints model:request with modelId', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.MODEL_REQUEST, { modelId: 'llama3:latest' })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('model:request'))
    assert.ok(msg.includes('llama3:latest'))
  })

  it('prints model:response with duration', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.MODEL_RESPONSE, { modelId: 'llama3:latest', durationMs: 1234 })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('model:response'))
    assert.ok(msg.includes('1234ms'))
  })

  it('prints tool:start with tool name', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, { toolName: 'read_file', args: { path: '/tmp' } })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('tool:start'))
    assert.ok(msg.includes('read_file'))
    assert.ok(msg.includes('/tmp'))
  })

  it('prints tool:start with multiple args in order', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, {
      toolName: 'bash',
      args: { command: 'ls -la', timeout_ms: 30000, cwd: '/tmp' },
    })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('command='))
    assert.ok(msg.includes('timeout_ms='))
    assert.ok(msg.includes('cwd='))
    assert.ok(msg.includes('"ls -la"'))
    assert.ok(msg.includes('30000'))
  })

  it('prints tool:start with empty args as just the name', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, { toolName: 'list_dir', args: {} })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('list_dir'))
    assert.ok(!msg.includes('('))
  })

  it('truncates long string args to 77 chars + ellipsis', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    const longString = 'x'.repeat(200)
    bus.emit(EventType.TOOL_START, {
      toolName: 'write_file',
      args: { path: '/tmp/out.txt', content: longString },
    })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('...'))
    assert.ok(!msg.includes('x'.repeat(200)))
  })

  it('summarizes array args as [N items]', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { tags: ['a', 'b', 'c', 'd'] },
    })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('[4 items]'))
    assert.ok(!msg.includes('"a"'))
  })

  it('summarizes object args as {N keys}', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { config: { a: 1, b: 2, c: 3 } },
    })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('{3 keys}'))
  })

  it('handles null and undefined values in args', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_START, {
      toolName: 'some_tool',
      args: { a: null, b: undefined },
    })

    const msg = (console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }).mock
      .calls[0]!.arguments[0] as string
    assert.ok(msg.includes('a=null'))
    assert.ok(msg.includes('b=undefined'))
  })

  it('prints tool:complete with tool name and duration', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_COMPLETE, { toolName: 'bash', durationMs: 567 })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('tool:complete'))
    assert.ok(msg.includes('bash'))
    assert.ok(msg.includes('567ms'))
  })

  it('prints tool:error with tool name and error message', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.TOOL_ERROR, {
      toolName: 'write_file',
      error: new Error('permission denied'),
    })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 1)
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(msg.includes('tool:error'))
    assert.ok(msg.includes('write_file'))
    assert.ok(msg.includes('permission denied'))
  })

  it('prints all events when multiple are emitted', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.MODEL_REQUEST, { modelId: 'test' })
    bus.emit(EventType.MODEL_RESPONSE, { modelId: 'test', durationMs: 100 })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    assert.strictEqual(call.mock.calls.length, 3)
  })

  it('prints timestamp from event metadata', () => {
    mock.method(console, 'log')
    new ConsoleEventSubscriber(bus)

    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    const msg = call.mock.calls[0]!.arguments[0] as string
    assert.ok(/^\[\d{2}:\d{2}:\d{2}\]/.test(msg), 'expected timestamp prefix')
  })
})
