import { describe, it } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { EventType, type Event } from '@core/events/types.js'
import type { EventMetadata } from '@core/events/types.js'
import type { MetricSnapshot } from '@core/metrics/metrics_interface.js'

function makeEvent(
  type: EventType,
  payload: unknown,
  metadata: Partial<EventMetadata> = {},
): Event {
  return {
    type,
    payload: payload as never,
    metadata: {
      traceId: 'trace-1',
      spanId: `span-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: metadata.timestamp ?? '2026-06-30T19:00:00.000Z',
      sequence: metadata.sequence ?? 1,
      ...metadata,
    },
  }
}

describe('inspect — buildSummary', () => {
  it('counts events by type and aggregates model latency per modelId', async () => {
    const { buildSummary } = await import('@/app/cli/commands/inspect.js')
    const events: Event[] = [
      makeEvent(
        EventType.RUNTIME_START,
        { agentName: 'a' },
        { sequence: 1, timestamp: '2026-06-30T19:00:00.000Z' },
      ),
      makeEvent(
        EventType.MODEL_RESPONSE,
        {
          modelId: 'gpt-4o-mini',
          durationMs: 500,
          usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
        },
        { sequence: 2, timestamp: '2026-06-30T19:00:01.000Z' },
      ),
      makeEvent(
        EventType.MODEL_RESPONSE,
        {
          modelId: 'gpt-4o-mini',
          durationMs: 1500,
          usage: { promptTokens: 200, completionTokens: 100, totalTokens: 300 },
        },
        { sequence: 3, timestamp: '2026-06-30T19:00:03.000Z' },
      ),
      makeEvent(EventType.RUNTIME_STOP, {}, { sequence: 4, timestamp: '2026-06-30T19:00:05.000Z' }),
    ]

    const summary = buildSummary(events, [])
    assert.strictEqual(summary.counts[EventType.RUNTIME_START], 1)
    assert.strictEqual(summary.counts[EventType.MODEL_RESPONSE], 2)
    assert.strictEqual(summary.modelLatency['gpt-4o-mini']?.count, 2)
    assert.strictEqual(summary.modelLatency['gpt-4o-mini']?.avg, 1000)
    assert.strictEqual(summary.modelLatency['gpt-4o-mini']?.max, 1500)
    assert.strictEqual(summary.tokens.prompt, 300)
    assert.strictEqual(summary.tokens.completion, 150)
    assert.ok(summary.tokens.costUsd > 0)
    assert.strictEqual(summary.durationMs, 5000)
  })

  it('aggregates tool latency and counts errors', async () => {
    const { buildSummary } = await import('@/app/cli/commands/inspect.js')
    const events: Event[] = [
      makeEvent(
        EventType.TOOL_COMPLETE,
        { toolName: 'bash', durationMs: 100, outputChars: 400, outputTokens: 100 },
        { timestamp: '2026-06-30T19:00:00.000Z' },
      ),
      makeEvent(
        EventType.TOOL_COMPLETE,
        { toolName: 'bash', durationMs: 300, outputChars: 400, outputTokens: 100 },
        { timestamp: '2026-06-30T19:00:01.000Z' },
      ),
      makeEvent(
        EventType.TOOL_ERROR,
        { toolName: 'bash', error: new Error('fail') },
        { timestamp: '2026-06-30T19:00:02.000Z' },
      ),
      makeEvent(
        EventType.AGENT_ERROR,
        { sessionId: 's', error: new Error('agent-fail') },
        { timestamp: '2026-06-30T19:00:03.000Z' },
      ),
    ]

    const summary = buildSummary(events, [])
    assert.strictEqual(summary.toolLatency['bash']?.count, 2)
    assert.strictEqual(summary.toolLatency['bash']?.avg, 200)
    assert.strictEqual(summary.errors.tool, 1)
    assert.strictEqual(summary.errors.agent, 1)
    assert.strictEqual(summary.errors.runtime, 0)
  })

  it('returns costUsd=0 and no priced-model error when no priced models are present', async () => {
    const { buildSummary } = await import('@/app/cli/commands/inspect.js')
    const events: Event[] = [
      makeEvent(
        EventType.MODEL_RESPONSE,
        {
          modelId: 'llama3.1:8b',
          durationMs: 100,
          usage: { promptTokens: 1000, completionTokens: 500, totalTokens: 1500 },
        },
        { timestamp: '2026-06-30T19:00:00.000Z' },
      ),
    ]

    const summary = buildSummary(events, [])
    assert.strictEqual(summary.tokens.costUsd, 0)
    assert.strictEqual(summary.tokens.total, 1500)
  })

  it('overrides cost from the metrics file when present', async () => {
    const { buildSummary } = await import('@/app/cli/commands/inspect.js')
    const events: Event[] = [
      makeEvent(
        EventType.MODEL_RESPONSE,
        {
          modelId: 'gpt-4o-mini',
          durationMs: 100,
          usage: { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000 },
        },
        { timestamp: '2026-06-30T19:00:00.000Z' },
      ),
    ]
    const metrics: MetricSnapshot[] = [
      { type: 'counter', name: 'cost.usd', labels: { modelId: 'gpt-4o-mini' }, value: 0.5 },
    ]

    const summary = buildSummary(events, metrics)
    assert.ok(Math.abs(summary.tokens.costUsd - 0.5) < 1e-9)
  })
})

describe('InspectCommand — CLI integration', () => {
  it('exits 1 when the events file does not exist', async () => {
    const { InspectCommand } = await import('@/app/cli/commands/inspect.js')
    const cmd = new InspectCommand().create()
    const root = join(tmpdir(), `inspect_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(root, { recursive: true })
    try {
      const eventsPath = join(root, 'missing.jsonl')
      const captured: string[] = []
      const origWrite = process.stderr.write.bind(process.stderr)
      process.stderr.write = ((chunk: string | Uint8Array) => {
        captured.push(typeof chunk === 'string' ? chunk : chunk.toString())
        return true
      }) as typeof process.stderr.write
      const prevExit = process.exitCode
      process.exitCode = 0
      try {
        await cmd.parseAsync(['node', 'inspect', 'test-session', '--events-path', eventsPath])
        assert.strictEqual(process.exitCode, 1)
      } finally {
        process.stderr.write = origWrite
        process.exitCode = prevExit
      }
      const text = captured.join('')
      assert.ok(text.includes('Events file not found'))
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('reads events.jsonl and prints a summary', async () => {
    const { InspectCommand } = await import('@/app/cli/commands/inspect.js')
    const cmd = new InspectCommand().create()
    const root = join(tmpdir(), `inspect_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(root, { recursive: true })
    try {
      const eventsPath = join(root, 'events.jsonl')
      const events: Event[] = [
        makeEvent(
          EventType.RUNTIME_START,
          { agentName: 'a' },
          {
            timestamp: '2026-06-30T19:00:00.000Z',
            sequence: 1,
          },
        ),
        makeEvent(
          EventType.MODEL_RESPONSE,
          {
            modelId: 'gpt-4o-mini',
            durationMs: 500,
            usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
          },
          { timestamp: '2026-06-30T19:00:01.000Z', sequence: 2 },
        ),
        makeEvent(
          EventType.RUNTIME_STOP,
          {},
          {
            timestamp: '2026-06-30T19:00:05.000Z',
            sequence: 3,
          },
        ),
      ]
      await writeFile(eventsPath, events.map((e) => JSON.stringify(e)).join('\n') + '\n')

      const out: string[] = []
      const origWrite = process.stdout.write.bind(process.stdout)
      process.stdout.write = ((chunk: string | Uint8Array) => {
        out.push(typeof chunk === 'string' ? chunk : chunk.toString())
        return true
      }) as typeof process.stdout.write
      try {
        await cmd.parseAsync(['node', 'inspect', 'test-session', '--events-path', eventsPath])
      } finally {
        process.stdout.write = origWrite
      }
      const text = out.join('')
      assert.ok(text.includes('Session: test-session'))
      assert.ok(text.includes('Events:  3'))
      assert.ok(text.includes('Model latency:'))
      assert.ok(text.includes('gpt-4o-mini'))
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('--json outputs valid JSON', async () => {
    const { InspectCommand } = await import('@/app/cli/commands/inspect.js')
    const cmd = new InspectCommand().create()
    const root = join(tmpdir(), `inspect_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(root, { recursive: true })
    try {
      const eventsPath = join(root, 'events.jsonl')
      const events: Event[] = [
        makeEvent(
          EventType.RUNTIME_START,
          { agentName: 'a' },
          {
            timestamp: '2026-06-30T19:00:00.000Z',
            sequence: 1,
          },
        ),
      ]
      await writeFile(eventsPath, events.map((e) => JSON.stringify(e)).join('\n') + '\n')

      const out: string[] = []
      const origWrite = process.stdout.write.bind(process.stdout)
      process.stdout.write = ((chunk: string | Uint8Array) => {
        out.push(typeof chunk === 'string' ? chunk : chunk.toString())
        return true
      }) as typeof process.stdout.write
      try {
        await cmd.parseAsync([
          'node',
          'inspect',
          'test-session',
          '--events-path',
          eventsPath,
          '--json',
        ])
      } finally {
        process.stdout.write = origWrite
      }
      const text = out.join('')
      const parsed = JSON.parse(text)
      assert.strictEqual(parsed.sessionId, 'test-session')
      assert.strictEqual(parsed.events.length, 1)
      assert.ok(parsed.summary)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('--trace filters events by traceId', async () => {
    const { InspectCommand } = await import('@/app/cli/commands/inspect.js')
    const cmd = new InspectCommand().create()
    const root = join(tmpdir(), `inspect_test_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    await mkdir(root, { recursive: true })
    try {
      const eventsPath = join(root, 'events.jsonl')
      const events: Event[] = [
        makeEvent(EventType.RUNTIME_START, { agentName: 'a' }, { traceId: 'a', sequence: 1 }),
        makeEvent(EventType.RUNTIME_START, { agentName: 'b' }, { traceId: 'b', sequence: 2 }),
      ]
      await writeFile(eventsPath, events.map((e) => JSON.stringify(e)).join('\n') + '\n')

      const out: string[] = []
      const origWrite = process.stdout.write.bind(process.stdout)
      process.stdout.write = ((chunk: string | Uint8Array) => {
        out.push(typeof chunk === 'string' ? chunk : chunk.toString())
        return true
      }) as typeof process.stdout.write
      try {
        await cmd.parseAsync([
          'node',
          'inspect',
          'test-session',
          '--events-path',
          eventsPath,
          '--json',
          '--trace',
          'a',
        ])
      } finally {
        process.stdout.write = origWrite
      }
      const parsed = JSON.parse(out.join(''))
      assert.strictEqual(parsed.events.length, 1)
      assert.strictEqual(parsed.events[0].metadata.traceId, 'a')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
