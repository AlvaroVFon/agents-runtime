import { EventHandlerRegistry } from '@core/events/event_handler_registry.js'
import { EventType, type EventPayloads } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { Logger } from '@core/logger/logger_interface.js'

export class ConsoleEventSubscriber {
  private readonly registry: EventHandlerRegistry

  constructor(bus: EventBus, logger: Logger) {
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.RUNTIME_START]
        logger.info(`▶ runtime:start [${p.agentName}]`)
      })
      .on(EventType.AGENT_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_START]
        logger.info(`  agent:start [${p.agentName}]`)
      })
      .on(EventType.AGENT_STEP, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_STEP]
        logger.info(`  agent:step #${p.step} | ${p.action} [${p.agentName}]`)
      })
      .on(EventType.AGENT_SWITCH, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_SWITCH]
        logger.info(`  agent:switch ${p.from} → ${p.to}`)
      })
      .on(EventType.AGENT_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_COMPLETE]
        logger.info(`  agent:complete [${p.agentName}] (${p.stopReason})`)
      })
      .on(EventType.STATE_CHANGE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.STATE_CHANGE]
        logger.info(`  state:change ${p.key}: ${String(p.previous)} → ${String(p.next)}`)
      })
      .on(EventType.STATE_SNAPSHOT, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.STATE_SNAPSHOT]
        const s = p.snapshot as {
          status?: string
          agentName?: string | null
          currentIteration?: number
        }
        logger.info(
          `  state:snapshot status=${s.status ?? '?'} agent=${s.agentName ?? '?'} iter=${s.currentIteration ?? 0}`,
        )
      })
      .on(EventType.CONTEXT_TRIM, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.CONTEXT_TRIM]
        logger.info(
          `  context:trim ${p.beforeTokens} → ${p.afterTokens} (saved ${p.beforeTokens - p.afterTokens})`,
        )
      })
      .on(EventType.WORKFLOW_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_START]
        logger.info(`▶ workflow:start ${p.workflowId.slice(0, 8)}`)
      })
      .on(EventType.WORKFLOW_STEP_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_START]
        logger.info(`  workflow:step:start ${p.step}`)
      })
      .on(EventType.WORKFLOW_STEP_DONE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_DONE]
        logger.info(`  workflow:step:done ${p.step} → ${p.result}`)
      })
      .on(EventType.WORKFLOW_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_COMPLETE]
        logger.info(`■ workflow:complete (${p.totalSteps} steps)`)
      })
      .on(EventType.WORKFLOW_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_ERROR]
        logger.info(`✗ workflow:error ${p.error.message}`)
      })
      .on(EventType.RUNTIME_STOP, () => logger.info('■ runtime:stop'))
      .on(EventType.MODEL_REQUEST, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_REQUEST]
        logger.info(`    model:request ${p.modelId}`)
      })
      .on(EventType.MODEL_RESPONSE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
        logger.info(`    model:response ← ${p.durationMs}ms`)
      })
      .on(EventType.TOOL_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_START]
        const args = this.summarizeArgs(p.args)
        logger.info(`    tool:start ${p.toolName}${args}`)
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        logger.info(`    tool:complete → ${p.toolName} (${p.durationMs}ms)`)
      })
      .on(EventType.TOOL_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_ERROR]
        logger.info(`    tool:error ✗ ${p.toolName}: ${p.error.message}`)
      })

    this.registry.attach(bus)
  }

  private summarizeArgs(args: Record<string, unknown> | undefined): string {
    if (!args || Object.keys(args).length === 0) return ''
    const parts = Object.entries(args).map(([k, v]) => `${k}=${this.summarizeValue(v)}`)
    return `(${parts.join(', ')})`
  }

  private summarizeValue(value: unknown): string {
    if (value === null) return 'null'
    if (value === undefined) return 'undefined'
    if (typeof value === 'string') {
      if (value.length > 80) return JSON.stringify(value.slice(0, 77) + '...')
      return JSON.stringify(value)
    }
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    if (Array.isArray(value)) return `[${value.length} items]`
    if (typeof value === 'object') return `{${Object.keys(value as object).length} keys}`
    return String(value)
  }
}
