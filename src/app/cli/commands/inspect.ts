import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Command } from 'commander'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { priceFor, isPriced } from '@core/metrics/pricing.js'
import type { MetricSnapshot } from '@core/metrics/metrics_interface.js'
import {
  EventType,
  type Event,
  type EventMetadata,
  type EventPayloads,
} from '@core/events/types.js'

export interface InspectOptions {
  eventsPath?: string
  metricsPath?: string
  showEvents: boolean
  showMetrics: boolean
  traceId?: string
  json: boolean
}

export class InspectCommand {
  create(): Command {
    const cmd = new Command('inspect')
      .description('Inspect a session — events, metrics, and cost from JSONL files')
      .argument('<sessionId>', 'session id (e.g. 20260630-185728)')
      .option('--events-path <path>', 'override path to events.jsonl')
      .option('--metrics-path <path>', 'override path to metrics.jsonl')
      .option('--events', 'print every event in order', false)
      .option('--metrics', 'print metrics snapshot (counters and histograms)', false)
      .option('--trace <id>', 'filter events by traceId')
      .option('--json', 'output as JSON instead of human-readable', false)

    const exec = this.execute.bind(this)
    cmd.action((sessionId: string, options: Record<string, unknown>) => exec(sessionId, options))

    return cmd
  }

  private async execute(sessionId: string, raw: Record<string, unknown>): Promise<void> {
    const trace = raw['trace']
    const options: InspectOptions = {
      showEvents: (raw['events'] as boolean | undefined) ?? false,
      showMetrics: (raw['metrics'] as boolean | undefined) ?? false,
      json: (raw['json'] as boolean | undefined) ?? false,
      ...(raw['eventsPath'] !== undefined ? { eventsPath: raw['eventsPath'] as string } : {}),
      ...(raw['metricsPath'] !== undefined ? { metricsPath: raw['metricsPath'] as string } : {}),
      ...(typeof trace === 'string' ? { traceId: trace } : {}),
    }

    const paths = new FilePaths({})
    const defaultEvents = resolve(paths.sessionsDir, 'events', `${sessionId}.jsonl`)
    const defaultMetrics = resolve(paths.logsDir, `session_${sessionId}`, 'metrics.jsonl')
    const eventsPath = options.eventsPath ?? defaultEvents
    const metricsPath = options.metricsPath ?? defaultMetrics

    if (!existsSync(eventsPath)) {
      process.stderr.write(`Events file not found: ${eventsPath}\n`)
      process.exitCode = 1
      return
    }

    const events = await readJsonl<Event>(eventsPath)
    const filtered = options.traceId
      ? events.filter((e) => e.metadata.traceId === options.traceId)
      : events

    const metrics = existsSync(metricsPath) ? await readJsonl<MetricSnapshot>(metricsPath) : []

    if (options.json) {
      process.stdout.write(
        JSON.stringify(
          {
            sessionId,
            eventsPath,
            metricsPath,
            events: filtered,
            metrics,
            summary: buildSummary(filtered, metrics),
          },
          null,
          2,
        ) + '\n',
      )
      return
    }

    const summary = buildSummary(filtered, metrics)
    process.stdout.write(formatSummary(sessionId, filtered.length, summary, options.traceId))

    if (options.showEvents) process.stdout.write(formatEvents(filtered))
    if (options.showMetrics && metrics.length > 0) {
      process.stdout.write(formatMetrics(metrics))
    } else if (options.showMetrics) {
      process.stdout.write('(no metrics file found)\n')
    }
  }
}

interface SessionSummary {
  startTime: string | null
  endTime: string | null
  durationMs: number
  counts: Record<string, number>
  modelLatency: Record<string, { count: number; sum: number; avg: number; max: number }>
  toolLatency: Record<string, { count: number; sum: number; avg: number; max: number }>
  tokens: { prompt: number; completion: number; total: number; costUsd: number }
  errors: { model: number; tool: number; agent: number; runtime: number; workflow: number }
}

export function buildSummary(events: Event[], metrics: MetricSnapshot[]): SessionSummary {
  const counts: Record<string, number> = {}
  const modelLatency: SessionSummary['modelLatency'] = {}
  const toolLatency: SessionSummary['toolLatency'] = {}
  let prompt = 0
  let completion = 0
  let total = 0
  let costUsd = 0
  const errors = { model: 0, tool: 0, agent: 0, runtime: 0, workflow: 0 }
  let startTime: string | null = null
  let endTime: string | null = null

  for (const e of events) {
    counts[e.type] = (counts[e.type] ?? 0) + 1
    if (!startTime || e.metadata.timestamp < startTime) startTime = e.metadata.timestamp
    if (!endTime || e.metadata.timestamp > endTime) endTime = e.metadata.timestamp

    if (e.type === EventType.MODEL_RESPONSE) {
      const p = e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
      const slot = (modelLatency[p.modelId] ??= { count: 0, sum: 0, avg: 0, max: 0 })
      slot.count++
      slot.sum += p.durationMs
      slot.max = Math.max(slot.max, p.durationMs)
      const usage = p.usage ?? { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
      prompt += usage.promptTokens
      completion += usage.completionTokens
      total += usage.totalTokens
      const cost = priceFor(p.modelId, usage)
      if (cost.priced) costUsd += cost.totalUsd
    }
    if (e.type === EventType.TOOL_COMPLETE) {
      const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
      const slot = (toolLatency[p.toolName] ??= { count: 0, sum: 0, avg: 0, max: 0 })
      slot.count++
      slot.sum += p.durationMs
      slot.max = Math.max(slot.max, p.durationMs)
    }
    if (e.type === EventType.MODEL_ERROR) errors.model++
    if (e.type === EventType.TOOL_ERROR) errors.tool++
    if (e.type === EventType.AGENT_ERROR) errors.agent++
    if (e.type === EventType.RUNTIME_ERROR) errors.runtime++
    if (e.type === EventType.WORKFLOW_ERROR) errors.workflow++
  }

  for (const v of Object.values(modelLatency)) v.avg = v.sum / v.count
  for (const v of Object.values(toolLatency)) v.avg = v.sum / v.count

  for (const m of metrics) {
    if (m.type === 'counter' && m.name === 'cost.usd') costUsd = m.value
  }

  const durationMs =
    startTime && endTime ? new Date(endTime).getTime() - new Date(startTime).getTime() : 0

  return {
    startTime,
    endTime,
    durationMs,
    counts,
    modelLatency,
    toolLatency,
    tokens: { prompt, completion, total, costUsd },
    errors,
  }
}

function formatSummary(
  sessionId: string,
  eventCount: number,
  s: SessionSummary,
  traceId?: string,
): string {
  const lines: string[] = []
  lines.push(`Session: ${sessionId}${traceId ? `  (trace ${traceId.slice(0, 8)})` : ''}`)
  lines.push(`Events:  ${eventCount}`)
  if (s.startTime && s.endTime) {
    lines.push(`Window:  ${s.startTime} → ${s.endTime}  (${(s.durationMs / 1000).toFixed(2)}s)`)
  }
  const totalErrors =
    s.errors.model + s.errors.tool + s.errors.agent + s.errors.runtime + s.errors.workflow
  lines.push(
    `Errors:  ${totalErrors} (model=${s.errors.model} tool=${s.errors.tool} agent=${s.errors.agent} runtime=${s.errors.runtime} workflow=${s.errors.workflow})`,
  )

  if (Object.keys(s.modelLatency).length > 0) {
    lines.push('')
    lines.push('Model latency:')
    for (const [model, v] of Object.entries(s.modelLatency)) {
      lines.push(
        `  ${model.padEnd(20)} ${v.count} calls, avg ${(v.avg / 1000).toFixed(2)}s, max ${(v.max / 1000).toFixed(2)}s`,
      )
    }
  }
  if (Object.keys(s.toolLatency).length > 0) {
    lines.push('')
    lines.push('Tool latency:')
    for (const [tool, v] of Object.entries(s.toolLatency)) {
      lines.push(
        `  ${tool.padEnd(20)} ${v.count} calls, avg ${(v.avg / 1000).toFixed(2)}s, max ${(v.max / 1000).toFixed(2)}s`,
      )
    }
  }
  if (s.tokens.total > 0) {
    lines.push('')
    const pricedModels = Object.keys(s.modelLatency).filter((m) => isPriced(m))
    const costNote =
      pricedModels.length > 0
        ? ` (priced models: ${pricedModels.length})`
        : ' (no priced models in this session)'
    lines.push(
      `Tokens:  prompt=${s.tokens.prompt.toLocaleString('en-US')}  completion=${s.tokens.completion.toLocaleString('en-US')}  total=${s.tokens.total.toLocaleString('en-US')}`,
    )
    lines.push(`Cost:    $${s.tokens.costUsd.toFixed(4)}${costNote}`)
  }
  return lines.join('\n') + '\n'
}

function formatEvents(events: Event[]): string {
  const lines: string[] = ['', 'Timeline:']
  for (const e of events) {
    const m: EventMetadata = e.metadata
    const parent = m.parentSpanId ? ` ← ${m.parentSpanId.slice(0, 8)}` : ''
    lines.push(
      `  ${m.timestamp}  ${m.sequence.toString().padStart(4, ' ')}  ${e.type.padEnd(24)}${parent}`,
    )
  }
  return lines.join('\n') + '\n'
}

function formatMetrics(metrics: MetricSnapshot[]): string {
  const lines: string[] = ['', 'Metrics:']
  for (const m of metrics) {
    if (m.type === 'counter') {
      const labels = Object.keys(m.labels).length > 0 ? ` ${JSON.stringify(m.labels)}` : ''
      lines.push(`  counter    ${m.name}${labels} = ${m.value}`)
    } else {
      const labels = Object.keys(m.labels).length > 0 ? ` ${JSON.stringify(m.labels)}` : ''
      lines.push(
        `  histogram  ${m.name}${labels}  count=${m.count} avg=${m.avg.toFixed(2)} p50=${m.p50} p95=${m.p95} max=${m.max}`,
      )
    }
  }
  return lines.join('\n') + '\n'
}

async function readJsonl<T>(path: string): Promise<T[]> {
  const content = await readFile(path, 'utf-8')
  const out: T[] = []
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '') continue
    out.push(JSON.parse(trimmed) as T)
  }
  return out
}
