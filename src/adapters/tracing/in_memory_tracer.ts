import { randomUUID } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { finished } from 'node:stream/promises'
import {
  SpanStatus,
  type Span,
  type SpanContext,
  type SpanStartContext,
  type SpanEvent,
  type Tracer,
} from '@core/tracing/tracer_interface.js'

export class InMemoryTracer implements Tracer {
  private readonly spans: Span[] = []

  startSpan(name: string, context?: SpanStartContext): Span {
    const span: Span = {
      name,
      spanId: randomUUID(),
      traceId: context?.traceId ?? randomUUID(),
      startTime: Date.now(),
      status: SpanStatus.OK,
      attributes: {},
      events: [],
    }
    if (context?.parentSpanId !== undefined) {
      ;(span as { parentSpanId?: string }).parentSpanId = context.parentSpanId
    }
    this.spans.push(span)
    return span
  }

  endSpan(span: Span, status: SpanStatus = SpanStatus.OK): void {
    span.endTime = Date.now()
    span.status = status
  }

  setAttribute(span: Span, key: string, value: unknown): void {
    span.attributes[key] = value
  }

  addEvent(span: Span, name: string, attributes?: Record<string, unknown>): void {
    const event: SpanEvent = { name, timestamp: Date.now() }
    if (attributes !== undefined) {
      event.attributes = attributes
    }
    span.events.push(event)
  }

  childContext(span: Span, sessionId?: string): SpanContext {
    const ctx: SpanContext = { traceId: span.traceId, parentSpanId: span.spanId }
    if (sessionId !== undefined) {
      ctx.sessionId = sessionId
    }
    return ctx
  }

  getAll(): readonly Span[] {
    return this.spans
  }

  async flush(filePath: string): Promise<void> {
    const resolved = resolve(filePath)
    const dir = dirname(resolved)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    const stream = createWriteStream(resolved, { flags: 'w' })
    for (const span of this.spans) {
      stream.write(JSON.stringify(span) + '\n')
    }
    stream.end()
    await finished(stream)
  }
}
