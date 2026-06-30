import { describe, it } from 'node:test'
import assert from 'node:assert'
import { unlink } from 'node:fs/promises'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { InMemoryMetrics } from '@adapters/metrics/in_memory_metrics.js'

function tmpPath(): string {
  return join(tmpdir(), `metrics_test_${Date.now()}_${Math.random().toString(36).slice(2)}.jsonl`)
}

describe('InMemoryMetrics', () => {
  it('creates counters that accumulate', () => {
    const m = new InMemoryMetrics()
    m.counter('foo').inc()
    m.counter('foo').inc(3)
    const snap = m.snapshot()
    const c = snap.find((s) => s.name === 'foo' && s.type === 'counter')
    assert.ok(c)
    if (c && c.type === 'counter') assert.strictEqual(c.value, 4)
  })

  it('separates counters with different labels', () => {
    const m = new InMemoryMetrics()
    m.counter('foo', { kind: 'a' }).inc()
    m.counter('foo', { kind: 'b' }).inc(2)
    const snap = m.snapshot()
    const counters = snap.filter((s) => s.name === 'foo' && s.type === 'counter')
    assert.strictEqual(counters.length, 2)
  })

  it('treats label order as equivalent (normalized keys)', () => {
    const m = new InMemoryMetrics()
    m.counter('foo', { a: '1', b: '2' }).inc()
    m.counter('foo', { b: '2', a: '1' }).inc()
    const snap = m.snapshot()
    const counters = snap.filter((s) => s.name === 'foo' && s.type === 'counter')
    assert.strictEqual(counters.length, 1)
    if (counters[0] && counters[0].type === 'counter') {
      assert.strictEqual(counters[0].value, 2)
    }
  })

  it('histogram records count/sum/min/max/avg/p50/p95', () => {
    const m = new InMemoryMetrics()
    const h = m.histogram('lat')
    for (const v of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) h.record(v)
    const snap = m.snapshot()
    const found = snap.find((s) => s.name === 'lat' && s.type === 'histogram')
    assert.ok(found)
    if (found && found.type === 'histogram') {
      assert.strictEqual(found.count, 10)
      assert.strictEqual(found.sum, 550)
      assert.strictEqual(found.min, 10)
      assert.strictEqual(found.max, 100)
      assert.strictEqual(found.avg, 55)
      assert.strictEqual(found.p50, 60)
      assert.strictEqual(found.p95, 100)
    }
  })

  it('histogram with no recordings returns zeros', () => {
    const m = new InMemoryMetrics()
    m.histogram('empty')
    const snap = m.snapshot()
    const found = snap.find((s) => s.name === 'empty' && s.type === 'histogram')
    assert.ok(found)
    if (found && found.type === 'histogram') {
      assert.strictEqual(found.count, 0)
      assert.strictEqual(found.sum, 0)
      assert.strictEqual(found.p50, 0)
    }
  })

  it('flush writes one JSONL line per metric', async () => {
    const m = new InMemoryMetrics()
    m.counter('c1').inc(5)
    m.histogram('h1').record(42)
    const path = tmpPath()
    try {
      await m.flush(path)
      const content = await readFile(path, 'utf-8')
      const lines = content.trim().split('\n')
      assert.strictEqual(lines.length, 2)
      const c1 = JSON.parse(lines[0]!)
      assert.strictEqual(c1.name, 'c1')
      assert.strictEqual(c1.value, 5)
      const h1 = JSON.parse(lines[1]!)
      assert.strictEqual(h1.name, 'h1')
      assert.strictEqual(h1.count, 1)
      assert.strictEqual(h1.max, 42)
    } finally {
      await unlink(path).catch(() => {})
    }
  })
})
