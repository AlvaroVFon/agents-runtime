import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert'

import { StatsCollector } from '@/adapters/events/subscribers/stats_collector.subscriber.js'
import { EventBusAdapter } from '@/adapters/events/event_bus.adapter.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { EventType } from '@/core/events/types.js'

describe('StatsCollector', () => {
  let bus: EventBusAdapter
  let stats: StatsCollector

  beforeEach(() => {
    bus = new EventBusAdapter({ logger: new ConsoleLogger('test') })
    stats = new StatsCollector(bus)
  })

  afterEach(() => {
    mock.reset()
  })

  it('counts model calls and latency', () => {
    bus.emit(EventType.MODEL_RESPONSE, { modelId: 'm', durationMs: 500 })
    bus.emit(EventType.MODEL_RESPONSE, { modelId: 'm', durationMs: 1500 })

    assert.strictEqual(stats.modelCalls, 2)
    assert.strictEqual(stats.modelTotalLatency, 2000)
  })

  it('counts tool calls and latency', () => {
    bus.emit(EventType.TOOL_COMPLETE, { toolName: 'bash', durationMs: 300 })
    bus.emit(EventType.TOOL_COMPLETE, { toolName: 'read', durationMs: 700 })

    assert.strictEqual(stats.toolCalls, 2)
    assert.strictEqual(stats.toolTotalLatency, 1000)
  })

  it('counts tool errors', () => {
    bus.emit(EventType.TOOL_ERROR, { toolName: 'bash', error: new Error('fail') })

    assert.strictEqual(stats.toolErrors, 1)
  })

  it('counts iterations on AGENT_STEP', () => {
    bus.emit(EventType.AGENT_STEP, { step: 1, action: 'execute', agentName: 'test' })
    bus.emit(EventType.AGENT_STEP, { step: 2, action: 'execute', agentName: 'test' })

    assert.strictEqual(stats.iterations, 2)
  })

  it('sets startTime on RUNTIME_START', () => {
    assert.strictEqual(stats.startTime, null)

    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })

    assert.ok(stats.startTime !== null)
  })

  it('prints summary on RUNTIME_STOP', () => {
    mock.method(console, 'log')
    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.MODEL_RESPONSE, { modelId: 'm', durationMs: 1000 })
    bus.emit(EventType.TOOL_COMPLETE, { toolName: 'bash', durationMs: 500 })
    bus.emit(EventType.RUNTIME_STOP)

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    const output = call.mock.calls.map((c) => c.arguments[0] as string).join('\n')
    assert.ok(output.includes('Duration'))
    assert.ok(output.includes('Model'))
    assert.ok(output.includes('Tools'))
  })

  it('handles no events gracefully', () => {
    mock.method(console, 'log')
    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.RUNTIME_STOP)

    const call = console.log as unknown as { mock: { calls: { arguments: unknown[] }[] } }
    const output = call.mock.calls.map((c) => c.arguments[0] as string).join('\n')
    assert.ok(output.includes('0 calls'))
  })
})
