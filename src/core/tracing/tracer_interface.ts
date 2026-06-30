export enum SpanStatus {
  OK = 'ok',
  ERROR = 'error',
}

export interface SpanEvent {
  name: string
  timestamp: number
  attributes?: Record<string, unknown>
}

export interface Span {
  readonly name: string
  readonly spanId: string
  readonly traceId: string
  readonly parentSpanId?: string
  readonly startTime: number
  endTime?: number
  status: SpanStatus
  attributes: Record<string, unknown>
  events: SpanEvent[]
}

export interface SpanStartContext {
  traceId?: string
  parentSpanId?: string
}

export interface SpanContext {
  traceId: string
  parentSpanId: string
  sessionId?: string
}

export interface Tracer {
  startSpan(name: string, context?: SpanStartContext): Span
  endSpan(span: Span, status?: SpanStatus): void
  setAttribute(span: Span, key: string, value: unknown): void
  addEvent(span: Span, name: string, attributes?: Record<string, unknown>): void
  childContext(span: Span, sessionId?: string): SpanContext
  getAll(): readonly Span[]
  flush(filePath: string): Promise<void>
}
