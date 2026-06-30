export type MetricLabels = Record<string, string>

export interface CounterSnapshot {
  type: 'counter'
  name: string
  labels: MetricLabels
  value: number
}

export interface HistogramSnapshot {
  type: 'histogram'
  name: string
  labels: MetricLabels
  count: number
  sum: number
  min: number
  max: number
  avg: number
  p50: number
  p95: number
}

export type MetricSnapshot = CounterSnapshot | HistogramSnapshot

export interface Counter {
  inc(by?: number): void
}

export interface Histogram {
  record(value: number): void
}

export interface Metrics {
  counter(name: string, labels?: MetricLabels): Counter
  histogram(name: string, labels?: MetricLabels): Histogram
  snapshot(): MetricSnapshot[]
  flush(filePath: string): Promise<void>
}
