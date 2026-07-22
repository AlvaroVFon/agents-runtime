import { EventHandlerRegistry } from '@core/events/event_handler_registry.js'
import { EventType, type EventPayloads } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { Logger } from '@core/logger/logger_interface.js'
import type { Colorizer } from '@core/logger/colorizer_interface.js'

export class ConsoleEventSubscriber {
  private readonly registry: EventHandlerRegistry
  private readonly colorizer: Colorizer | undefined

  constructor(bus: EventBus, logger: Logger, colorizer?: Colorizer) {
    this.colorizer = colorizer
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.RUNTIME_START]
        logger.info(this.fmtEvent('runtime:start', '▶ ', `[${p.agentName}]`))
      })
      .on(EventType.AGENT_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_START]
        logger.info(this.fmtEvent('agent:start', '  ', `[${p.agentName}]`))
      })
      .on(EventType.AGENT_STEP, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_STEP]
        logger.info(this.fmtEvent('agent:step', '  ', `#${p.step} | ${p.action} [${p.agentName}]`))
      })
      .on(EventType.AGENT_SWITCH, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_SWITCH]
        logger.info(this.fmtEvent('agent:switch', '  ', `${p.from} → ${p.to}`))
      })
      .on(EventType.AGENT_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_COMPLETE]
        logger.info(this.fmtEvent('agent:complete', '  ', `[${p.agentName}] (${p.stopReason})`))
      })
      .on(EventType.STATE_CHANGE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.STATE_CHANGE]
        logger.info(
          this.fmtEvent(
            'state:change',
            '  ',
            `${p.key}: ${String(p.previous)} → ${String(p.next)}`,
          ),
        )
      })
      .on(EventType.STATE_SNAPSHOT, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.STATE_SNAPSHOT]
        const s = p.snapshot as {
          status?: string
          agentName?: string | null
          currentIteration?: number
        }
        logger.info(
          this.fmtEvent(
            'state:snapshot',
            '  ',
            `status=${s.status ?? '?'} agent=${s.agentName ?? '?'} iter=${s.currentIteration ?? 0}`,
          ),
        )
      })
      .on(EventType.CONTEXT_TRIM, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.CONTEXT_TRIM]
        logger.info(
          this.fmtEvent(
            'context:trim',
            '  ',
            `${p.beforeTokens} → ${p.afterTokens} (saved ${p.beforeTokens - p.afterTokens})`,
          ),
        )
      })
      .on(EventType.WORKFLOW_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_START]
        logger.info(this.fmtEvent('workflow:start', '▶ ', `${p.workflowId.slice(0, 8)}`))
      })
      .on(EventType.WORKFLOW_STEP_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_START]
        logger.info(this.fmtEvent('workflow:step:start', '  ', `${p.step}`))
      })
      .on(EventType.WORKFLOW_STEP_DONE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_DONE]
        logger.info(this.fmtEvent('workflow:step:done', '  ', `${p.step} → ${p.result}`))
      })
      .on(EventType.WORKFLOW_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_COMPLETE]
        logger.info(this.fmtEvent('workflow:complete', '■ ', `(${p.totalSteps} steps)`))
      })
      .on(EventType.WORKFLOW_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_ERROR]
        logger.info(this.fmtEvent('workflow:error', '✗ ', p.error.message))
      })
      .on(EventType.RUNTIME_STOP, () => logger.info(this.fmtEvent('runtime:stop', '■ ', '')))
      .on(EventType.MODEL_REQUEST, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_REQUEST]
        logger.info(this.fmtEvent('model:request', '    ', p.modelId))
      })
      .on(EventType.MODEL_RESPONSE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
        logger.info(this.fmtEvent('model:response', '    ', `← ${p.durationMs}ms`))
      })
      .on(EventType.TOOL_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_START]
        const args = this.summarizeArgs(p.args)
        logger.info(this.fmtEvent('tool:start', '    ', `${p.toolName}${args}`))
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        logger.info(this.fmtEvent('tool:complete', '    ', `→ ${p.toolName} (${p.durationMs}ms)`))
      })
      .on(EventType.TOOL_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_ERROR]
        logger.info(this.fmtEvent('tool:error', '    ', `✗ ${p.toolName}: ${p.error.message}`))
      })

    this.registry.attach(bus)
  }

  private fmtEvent(eventType: string, glyph: string, payload: string): string {
    if (!this.colorizer || !this.colorizer.enabled) {
      return `${glyph}${eventType} ${payload}`
    }
    const colonIdx = eventType.indexOf(':')
    const family = colonIdx >= 0 ? eventType.slice(0, colonIdx) : eventType
    const action = colonIdx >= 0 ? eventType.slice(colonIdx + 1) : ''
    const C = this.colorizer
    const coloredLabel = action
      ? `${C.callType(family, family)}:${C.eventAction(action, action)}`
      : C.callType(family, family)
    const coloredPayload = C.eventPayload(payload)
    return `${glyph}${coloredLabel} ${coloredPayload}`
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
