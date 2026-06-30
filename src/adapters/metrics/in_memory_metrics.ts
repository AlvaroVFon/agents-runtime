import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { finished } from 'node:stream/promises'
import type {
  Counter,
  Histogram,
  MetricLabels,
  MetricSnapshot,
  Metrics,
} from '@core/metrics/metrics_interface.js'

class CounterImpl implements Counter {
  private value = 0
  constructor(
    private readonly name: string,
    private readonly labels: MetricLabels,
  ) {}
  inc(by = 1): void {
    this.value += by
  }
  snapshot(): MetricSnapshot {
    return { type: 'counter', name: this.name, labels: this.labels, value: this.value }
  }
}

class HistogramImpl implements Histogram {
  private values: number[] = []
  constructor(
    private readonly name: string,
    private readonly labels: MetricLabels,
  ) {}
  record(value: number): void {
    this.values.push(value)
  }
  snapshot(): MetricSnapshot {
    if (this.values.length === 0) {
      return {
        type: 'histogram',
        name: this.name,
        labels: this.labels,
        count: 0,
        sum: 0,
        min: 0,
        max: 0,
        avg: 0,
        p50: 0,
        p95: 0,
      }
    }
    const sorted = [...this.values].sort((a, b) => a - b)
    const sum = sorted.reduce((acc, v) => acc + v, 0)
    const len = sorted.length
    return {
      type: 'histogram',
      name: this.name,
      labels: this.labels,
      count: len,
      sum,
      min: sorted[0]!,
      max: sorted[len - 1]!,
      avg: sum / len,
      p50: sorted[Math.floor(len * 0.5)]!,
      p95: sorted[Math.min(len - 1, Math.floor(len * 0.95))]!,
    }
  }
}

export class InMemoryMetrics implements Metrics {
  private readonly counters = new Map<string, CounterImpl>()
  private readonly histograms = new Map<string, HistogramImpl>()

  counter(name: string, labels: MetricLabels = {}): Counter {
    const key = this.buildKey(name, labels)
    let c = this.counters.get(key)
    if (!c) {
      c = new CounterImpl(name, labels)
      this.counters.set(key, c)
    }
    return c
  }

  histogram(name: string, labels: MetricLabels = {}): Histogram {
    const key = this.buildKey(name, labels)
    let h = this.histograms.get(key)
    if (!h) {
      h = new HistogramImpl(name, labels)
      this.histograms.set(key, h)
    }
    return h
  }

  snapshot(): MetricSnapshot[] {
    const out: MetricSnapshot[] = []
    for (const c of this.counters.values()) out.push(c.snapshot())
    for (const h of this.histograms.values()) out.push(h.snapshot())
    return out
  }

  async flush(filePath: string): Promise<void> {
    const resolved = resolve(filePath)
    const dir = dirname(resolved)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    const stream = createWriteStream(resolved, { flags: 'w' })
    for (const m of this.snapshot()) {
      stream.write(JSON.stringify(m) + '\n')
    }
    stream.end()
    await finished(stream)
  }

  private buildKey(name: string, labels: MetricLabels): string {
    const entries = Object.keys(labels)
      .sort()
      .map((k) => [k, labels[k]] as const)
    return `${name}|${JSON.stringify(entries)}`
  }
}
