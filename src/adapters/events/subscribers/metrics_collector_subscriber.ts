import { join } from 'node:path'
import { EventHandlerRegistry } from '@core/events/event_handler_registry.js'
import { EventType, type EventPayloads } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { Logger } from '@core/logger/logger_interface.js'
import type { Metrics, MetricSnapshot } from '@core/metrics/metrics_interface.js'
import { priceFor } from '@core/metrics/pricing.js'

export interface MetricsCollectorOptions {
  bus: EventBus
  metrics: Metrics
  logger: Logger
  sessionId?: string
  sessionsDir?: string
}

export class MetricsCollector {
  private startTime: number | null = null
  private currentTraceId: string | null = null
  private readonly registry: EventHandlerRegistry

  constructor(private readonly options: MetricsCollectorOptions) {
    const { bus, metrics, logger } = this.options
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, (e) => {
        this.currentTraceId = e.metadata.traceId
        this.startTime = Date.now()
        metrics.counter('runtime.started').inc()
      })
      .on(EventType.RUNTIME_STOP, () => {
        this.printSummary(logger)
        void this.flush()
      })
      .on(EventType.AGENT_STEP, () => {
        metrics.counter('agent.steps').inc()
      })
      .on(EventType.AGENT_SWITCH, () => {
        metrics.counter('agent.switches').inc()
      })
      .on(EventType.WORKFLOW_STEP_DONE, () => {
        metrics.counter('workflow.steps').inc()
      })
      .on(EventType.MODEL_RESPONSE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
        metrics.counter('model.calls', { modelId: p.modelId }).inc()
        metrics.histogram('model.latency_ms', { modelId: p.modelId }).record(p.durationMs)
        metrics.counter('tokens.prompt', { modelId: p.modelId }).inc(p.usage.promptTokens)
        metrics.counter('tokens.completion', { modelId: p.modelId }).inc(p.usage.completionTokens)
        const cost = priceFor(p.modelId, p.usage)
        if (cost.priced) {
          metrics.counter('cost.usd', { modelId: p.modelId }).inc(cost.totalUsd)
        }
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        metrics.counter('tool.calls', { toolName: p.toolName }).inc()
        metrics.histogram('tool.latency_ms', { toolName: p.toolName }).record(p.durationMs)
      })
      .on(EventType.TOOL_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_ERROR]
        metrics.counter('tool.errors', { toolName: p.toolName }).inc()
      })

    this.registry.attach(bus)
  }

  private printSummary(logger: Logger): void {
    const snap = this.options.metrics.snapshot()
    const duration = this.startTime !== null ? Date.now() - this.startTime : 0
    const modelCalls = sumCounters(snap, 'model.calls')
    const modelLatency = sumHistograms(snap, 'model.latency_ms')
    const toolCalls = sumCounters(snap, 'tool.calls')
    const toolLatency = sumHistograms(snap, 'tool.latency_ms')
    const toolErrors = sumCounters(snap, 'tool.errors')
    const agentSwitches = sumCounters(snap, 'agent.switches')
    const workflowSteps = sumCounters(snap, 'workflow.steps')
    const agentSteps = sumCounters(snap, 'agent.steps')
    const tokensPrompt = sumCounters(snap, 'tokens.prompt')
    const tokensCompletion = sumCounters(snap, 'tokens.completion')
    const costUsd = sumCounters(snap, 'cost.usd')

    logger.info('═══════════════════════════════════')
    logger.info(` Duration: ${formatSeconds(duration)} (${agentSteps} steps)`)
    logger.info(
      ` Model:   ${modelCalls} calls, avg ${formatSeconds(modelLatency.avg)}, ${tokensPrompt + tokensCompletion} tokens ($${costUsd.toFixed(4)})`,
    )
    logger.info(
      ` Tools:   ${toolCalls} calls, avg ${formatSeconds(toolLatency.avg)}, ${toolErrors} errors`,
    )
    logger.info(` Agents:  ${agentSwitches} switches, ${workflowSteps} workflow steps`)
    logger.info('═══════════════════════════════════')
  }

  private async flush(): Promise<void> {
    const { sessionId, sessionsDir, metrics } = this.options
    if (!sessionId || !sessionsDir) return
    const traceId = this.currentTraceId ?? 'unknown'
    const path = join(sessionsDir, 'metrics', `${sessionId}-${traceId}.jsonl`)
    await metrics.flush(path).catch((err: unknown) => {
      this.options.logger.error('[MetricsCollector] flush failed:', err)
    })
  }
}

function sumCounters(snap: MetricSnapshot[], name: string): number {
  let total = 0
  for (const m of snap) {
    if (m.type === 'counter' && m.name === name) total += m.value
  }
  return total
}

function sumHistograms(
  snap: MetricSnapshot[],
  name: string,
): { count: number; avg: number; sum: number } {
  let count = 0
  let sum = 0
  for (const m of snap) {
    if (m.type === 'histogram' && m.name === name) {
      count += m.count
      sum += m.sum
    }
  }
  return { count, avg: count > 0 ? sum / count : 0, sum }
}

function formatSeconds(ms: number): string {
  if (ms <= 0) return '-'
  return `${(ms / 1000).toFixed(1)}s`
}
