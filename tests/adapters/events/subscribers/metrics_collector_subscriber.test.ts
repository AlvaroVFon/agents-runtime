import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { InMemoryMetrics } from '@adapters/metrics/in_memory_metrics.js'
import { MetricsCollector } from '@adapters/events/subscribers/metrics_collector_subscriber.js'
import { EventType } from '@core/events/types.js'
import type { Logger } from '@core/logger/logger_interface.js'

const testLoggerCalls: { info: unknown[][] } = { info: [] }

const testLogger: Logger = {
  debug: () => {},
  info: (...args: unknown[]) => testLoggerCalls.info.push(args),
  warn: () => {},
  error: () => {},
  child: () => testLogger,
}

function resetCalls(): void {
  testLoggerCalls.info = []
}

describe('MetricsCollector', () => {
  let bus: EventBusAdapter
  let metrics: InMemoryMetrics

  beforeEach(() => {
    resetCalls()
    bus = new EventBusAdapter({ logger: testLogger })
    metrics = new InMemoryMetrics()
    new MetricsCollector({ bus, metrics, logger: testLogger })
  })

  it('increments model.calls and records model.latency_ms on MODEL_RESPONSE', () => {
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'm',
      durationMs: 500,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    })
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'm',
      durationMs: 1500,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    })

    const snap = metrics.snapshot()
    const counter = snap.find(
      (s) => s.name === 'model.calls' && s.type === 'counter' && s.labels.modelId === 'm',
    )
    assert.ok(counter)
    if (counter && counter.type === 'counter') {
      assert.strictEqual(counter.value, 2)
    }
    const hist = snap.find((s) => s.name === 'model.latency_ms' && s.type === 'histogram')
    assert.ok(hist)
    if (hist && hist.type === 'histogram') {
      assert.strictEqual(hist.count, 2)
      assert.strictEqual(hist.sum, 2000)
    }
  })

  it('increments tool.calls and tool.errors', () => {
    bus.emit(EventType.TOOL_COMPLETE, {
      toolName: 'bash',
      durationMs: 300,
      outputChars: 1200,
      outputTokens: 300,
    })
    bus.emit(EventType.TOOL_COMPLETE, {
      toolName: 'read',
      durationMs: 700,
      outputChars: 4800,
      outputTokens: 1200,
    })
    bus.emit(EventType.TOOL_ERROR, { toolName: 'bash', error: new Error('fail') })

    const snap = metrics.snapshot()
    const totalCalls = snap
      .filter((s) => s.name === 'tool.calls' && s.type === 'counter')
      .reduce((sum, s) => sum + (s.type === 'counter' ? s.value : 0), 0)
    assert.strictEqual(totalCalls, 2)
    const errs = snap.find(
      (s) => s.name === 'tool.errors' && s.type === 'counter' && s.labels.toolName === 'bash',
    )
    assert.ok(errs)
    if (errs && errs.type === 'counter') assert.strictEqual(errs.value, 1)

    const bashChars = snap.find(
      (s) => s.name === 'tool.output_chars' && s.type === 'counter' && s.labels.toolName === 'bash',
    )
    assert.ok(bashChars)
    if (bashChars && bashChars.type === 'counter') assert.strictEqual(bashChars.value, 1200)

    const readTokens = snap.find(
      (s) =>
        s.name === 'tool.output_tokens' && s.type === 'counter' && s.labels.toolName === 'read',
    )
    assert.ok(readTokens)
    if (readTokens && readTokens.type === 'counter') assert.strictEqual(readTokens.value, 1200)
  })

  it('counts agent steps and switches', () => {
    bus.emit(EventType.AGENT_STEP, { step: 1, action: 'execute', agentName: 'a' })
    bus.emit(EventType.AGENT_STEP, { step: 2, action: 'execute', agentName: 'a' })
    bus.emit(EventType.AGENT_SWITCH, {
      sessionId: 's',
      from: 'a',
      to: 'b',
      task: 't',
    })

    const snap = metrics.snapshot()
    const steps = snap.find((s) => s.name === 'agent.steps' && s.type === 'counter')
    const switches = snap.find((s) => s.name === 'agent.switches' && s.type === 'counter')
    if (steps && steps.type === 'counter') assert.strictEqual(steps.value, 2)
    if (switches && switches.type === 'counter') assert.strictEqual(switches.value, 1)
  })

  it('records token usage and computes cost for priced models', () => {
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'gpt-4o-mini',
      durationMs: 100,
      usage: { promptTokens: 1_000_000, completionTokens: 1_000_000, totalTokens: 2_000_000 },
    })

    const snap = metrics.snapshot()
    const prompt = snap.find(
      (s) =>
        s.name === 'tokens.prompt' && s.type === 'counter' && s.labels.modelId === 'gpt-4o-mini',
    )
    const completion = snap.find(
      (s) =>
        s.name === 'tokens.completion' &&
        s.type === 'counter' &&
        s.labels.modelId === 'gpt-4o-mini',
    )
    const cost = snap.find(
      (s) => s.name === 'cost.usd' && s.type === 'counter' && s.labels.modelId === 'gpt-4o-mini',
    )
    assert.ok(prompt && prompt.type === 'counter')
    assert.ok(completion && completion.type === 'counter')
    assert.ok(cost && cost.type === 'counter')
    if (prompt && prompt.type === 'counter') assert.strictEqual(prompt.value, 1_000_000)
    if (completion && completion.type === 'counter') assert.strictEqual(completion.value, 1_000_000)
    if (cost && cost.type === 'counter') {
      assert.ok(Math.abs(cost.value - 0.75) < 1e-9)
    }
  })

  it('records zero cost for unpriced models without throwing', () => {
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'llama3.1:8b',
      durationMs: 100,
      usage: { promptTokens: 1000, completionTokens: 500, totalTokens: 1500 },
    })

    const snap = metrics.snapshot()
    const cost = snap.find(
      (s) => s.name === 'cost.usd' && s.type === 'counter' && s.labels.modelId === 'llama3.1:8b',
    )
    assert.strictEqual(cost, undefined)
  })

  it('prints summary on RUNTIME_STOP using the Logger port', () => {
    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.MODEL_RESPONSE, {
      modelId: 'm',
      durationMs: 1000,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    })
    bus.emit(EventType.TOOL_COMPLETE, {
      toolName: 'bash',
      durationMs: 500,
      outputChars: 400,
      outputTokens: 100,
    })
    bus.emit(EventType.RUNTIME_STOP)

    const text = testLoggerCalls.info.map((args) => args.map((a) => String(a)).join(' ')).join('\n')
    assert.ok(text.includes('Duration'))
    assert.ok(text.includes('Model'))
    assert.ok(text.includes('Tools'))
  })

  it('handles no events gracefully (0 calls)', () => {
    bus.emit(EventType.RUNTIME_START, { agentName: 'test' })
    bus.emit(EventType.RUNTIME_STOP)

    const text = testLoggerCalls.info.map((args) => args.map((a) => String(a)).join(' ')).join('\n')
    assert.ok(text.includes('0 calls'))
  })

  it('does not throw when flushed without a sessionId/sessionsDir', async () => {
    bus.emit(EventType.RUNTIME_STOP)
    await new Promise((r) => setImmediate(r))
  })
})
