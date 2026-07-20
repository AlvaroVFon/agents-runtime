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
  private readonly registry: EventHandlerRegistry

  constructor(private readonly options: MetricsCollectorOptions) {
    const { bus, metrics, logger } = this.options
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, () => {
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
        metrics.histogram('message.tokens', { role: 'assistant' }).record(p.usage.completionTokens)
        const cost = priceFor(p.modelId, p.usage)
        if (cost.priced) {
          metrics.counter('cost.usd', { modelId: p.modelId }).inc(cost.totalUsd)
        }
      })
      .on(EventType.CONTEXT_TRIM, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.CONTEXT_TRIM]
        metrics.counter('context.trim_count').inc()
        metrics.counter('context.trim_savings').inc(p.beforeTokens - p.afterTokens)
        metrics
          .histogram('context.trim_ratio')
          .record(p.beforeTokens > 0 ? p.afterTokens / p.beforeTokens : 1)
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        metrics.counter('tool.calls', { toolName: p.toolName }).inc()
        metrics.histogram('tool.latency_ms', { toolName: p.toolName }).record(p.durationMs)
        metrics.counter('tool.output_chars', { toolName: p.toolName }).inc(p.outputChars)
        metrics.counter('tool.output_tokens', { toolName: p.toolName }).inc(p.outputTokens)
        metrics.histogram('message.tokens', { role: 'tool' }).record(p.outputTokens)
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
    const toolOutputChars = sumCounters(snap, 'tool.output_chars')
    const toolOutputTokens = sumCounters(snap, 'tool.output_tokens')
    const contextTrims = sumCounters(snap, 'context.trim_count')
    const contextSavings = sumCounters(snap, 'context.trim_savings')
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
      ` Tools:   ${toolCalls} calls, avg ${formatSeconds(toolLatency.avg)}, ${toolErrors} errors | ${formatBytes(toolOutputChars)} out | ${toolOutputTokens} tok out`,
    )

    const toolNames = [
      ...new Set(snap.filter((m) => m.name === 'tool.calls').map((m) => m.labels.toolName)),
    ]
    for (const name of toolNames) {
      if (!name) continue
      const calls = snap.find(
        (m) => m.name === 'tool.calls' && m.type === 'counter' && m.labels.toolName === name,
      )
      const lat = snap.find(
        (m) => m.name === 'tool.latency_ms' && m.type === 'histogram' && m.labels.toolName === name,
      )
      const chars = snap.find(
        (m) => m.name === 'tool.output_chars' && m.type === 'counter' && m.labels.toolName === name,
      )
      const toks = snap.find(
        (m) =>
          m.name === 'tool.output_tokens' && m.type === 'counter' && m.labels.toolName === name,
      )
      const callCount = calls && calls.type === 'counter' ? calls.value : 0
      const avgLat = lat && lat.type === 'histogram' && lat.count > 0 ? lat.avg : 0
      const charCount = chars && chars.type === 'counter' ? chars.value : 0
      const tokCount = toks && toks.type === 'counter' ? toks.value : 0
      logger.info(
        `  ${name.padEnd(12)} ${String(callCount).padStart(4)} calls, avg ${formatMs(avgLat).padStart(5)} | ${formatBytes(charCount).padStart(8)} out | ${String(tokCount).padStart(6)} tok`,
      )
    }

    if (contextTrims > 0) {
      logger.info(
        ` Context: ${contextTrims} trims, ${formatNumber(contextSavings)} tok saved (${contextTrims === 1 ? 'once' : contextTrims + ' times'})`,
      )
    }

    const msgAssistant = sumHistograms(snap, 'message.tokens', { role: 'assistant' })
    const msgTool = sumHistograms(snap, 'message.tokens', { role: 'tool' })
    if (msgAssistant.count + msgTool.count > 0) {
      const parts: string[] = []
      if (msgAssistant.count > 0)
        parts.push(
          `asst avg ${formatNumber(Math.round(msgAssistant.avg))} tok ×${msgAssistant.count}`,
        )
      if (msgTool.count > 0)
        parts.push(`tool avg ${formatNumber(Math.round(msgTool.avg))} tok ×${msgTool.count}`)
      logger.info(` Messages: ${parts.join(', ')}`)
    }

    logger.info(` Agents:  ${agentSwitches} switches, ${workflowSteps} workflow steps`)
    logger.info('═══════════════════════════════════')
  }

  private async flush(): Promise<void> {
    const { sessionId, sessionsDir, metrics } = this.options
    if (!sessionId || !sessionsDir) return
    const path = join(sessionsDir, 'metrics', `${sessionId}.jsonl`)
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
  labels?: Record<string, string>,
): { count: number; avg: number; sum: number } {
  let count = 0
  let sum = 0
  for (const m of snap) {
    if (m.type !== 'histogram' || m.name !== name) continue
    if (labels) {
      const l = m.labels
      if (!Object.entries(labels).every(([k, v]) => l[k] === v)) continue
    }
    count += m.count
    sum += m.sum
  }
  return { count, avg: count > 0 ? sum / count : 0, sum }
}

function formatSeconds(ms: number): string {
  if (ms <= 0) return '-'
  return `${(ms / 1000).toFixed(1)}s`
}

function formatMs(ms: number): string {
  if (ms <= 0) return '-'
  if (ms < 1000) return `${ms.toFixed(0)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US')
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0'
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}
