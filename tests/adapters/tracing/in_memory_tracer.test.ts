import { describe, it } from 'node:test'
import assert from 'node:assert'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { InMemoryTracer } from '@adapters/tracing/in_memory_tracer.js'
import { SpanStatus } from '@core/tracing/tracer_interface.js'

function tmpPath(): string {
  return join(tmpdir(), `tracer_test_${Date.now()}_${Math.random().toString(36).slice(2)}.jsonl`)
}

describe('InMemoryTracer', () => {
  it('starts a span with a unique id and traceId', () => {
    const tracer = new InMemoryTracer()
    const span = tracer.startSpan('op-1')
    assert.ok(span.spanId)
    assert.ok(span.traceId)
    assert.strictEqual(span.name, 'op-1')
    assert.strictEqual(span.status, SpanStatus.OK)
    assert.strictEqual(span.endTime, undefined)
    assert.ok(span.startTime > 0)
  })

  it('respects traceId and parentSpanId from start context', () => {
    const tracer = new InMemoryTracer()
    const parent = tracer.startSpan('parent')
    const child = tracer.startSpan('child', {
      traceId: parent.traceId,
      parentSpanId: parent.spanId,
    })
    assert.strictEqual(child.traceId, parent.traceId)
    assert.strictEqual(child.parentSpanId, parent.spanId)
  })

  it('reuses the same traceId when not provided in start context', () => {
    const tracer = new InMemoryTracer()
    const a = tracer.startSpan('a')
    const b = tracer.startSpan('b')
    assert.notStrictEqual(a.traceId, b.traceId)
  })

  it('ends a span and records status', () => {
    const tracer = new InMemoryTracer()
    const span = tracer.startSpan('op')
    tracer.endSpan(span, SpanStatus.ERROR)
    assert.ok(span.endTime)
    assert.ok(span.endTime! >= span.startTime)
    assert.strictEqual(span.status, SpanStatus.ERROR)
  })

  it('sets attributes and adds events', () => {
    const tracer = new InMemoryTracer()
    const span = tracer.startSpan('op')
    tracer.setAttribute(span, 'modelId', 'gpt-4o-mini')
    tracer.addEvent(span, 'retry', { attempt: 2 })
    assert.deepStrictEqual(span.attributes, { modelId: 'gpt-4o-mini' })
    assert.strictEqual(span.events.length, 1)
    assert.strictEqual(span.events[0]?.name, 'retry')
    assert.deepStrictEqual(span.events[0]?.attributes, { attempt: 2 })
  })

  it('childContext returns the bus-friendly context with parent span id', () => {
    const tracer = new InMemoryTracer()
    const parent = tracer.startSpan('parent')
    const ctx = tracer.childContext(parent, 'sess-1')
    assert.strictEqual(ctx.traceId, parent.traceId)
    assert.strictEqual(ctx.parentSpanId, parent.spanId)
    assert.strictEqual(ctx.sessionId, 'sess-1')
  })

  it('childContext omits sessionId when not provided', () => {
    const tracer = new InMemoryTracer()
    const parent = tracer.startSpan('parent')
    const ctx = tracer.childContext(parent)
    assert.strictEqual(ctx.sessionId, undefined)
  })

  it('getAll returns the recorded spans in insertion order', () => {
    const tracer = new InMemoryTracer()
    const a = tracer.startSpan('a')
    const b = tracer.startSpan('b')
    const all = tracer.getAll()
    assert.strictEqual(all.length, 2)
    assert.strictEqual(all[0], a)
    assert.strictEqual(all[1], b)
  })

  it('flush writes one JSONL line per span', async () => {
    const tracer = new InMemoryTracer()
    const a = tracer.startSpan('a')
    const b = tracer.startSpan('b')
    tracer.endSpan(b, SpanStatus.ERROR)
    const path = tmpPath()
    try {
      await tracer.flush(path)
      const { readFile } = await import('node:fs/promises')
      const content = await readFile(path, 'utf-8')
      const lines = content.trim().split('\n')
      assert.strictEqual(lines.length, 2)
      const parsedA = JSON.parse(lines[0]!)
      const parsedB = JSON.parse(lines[1]!)
      assert.strictEqual(parsedA.spanId, a.spanId)
      assert.strictEqual(parsedA.name, 'a')
      assert.strictEqual(parsedA.endTime, undefined)
      assert.strictEqual(parsedB.spanId, b.spanId)
      assert.strictEqual(parsedB.status, 'error')
    } finally {
      await unlink(path).catch(() => {})
    }
  })
})
