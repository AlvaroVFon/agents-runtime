import { EventHandlerRegistry } from '@core/events/event_handler_registry.js'
import { EventType, type Event, type EventPayloads } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'

export class ConsoleEventSubscriber {
  private readonly registry: EventHandlerRegistry

  constructor(bus: EventBus) {
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.RUNTIME_START]
        this.print(e, `▶ runtime:start [${p.agentName}]`)
      })
      .on(EventType.AGENT_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_START]
        this.print(e, `  agent:start [${p.agentName}]`)
      })
      .on(EventType.AGENT_STEP, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_STEP]
        this.print(e, `  agent:step #${p.step} | ${p.action} [${p.agentName}]`)
      })
      .on(EventType.AGENT_SWITCH, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_SWITCH]
        this.print(e, `  agent:switch ${p.from} → ${p.to}`)
      })
      .on(EventType.AGENT_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_COMPLETE]
        this.print(e, `  agent:complete [${p.agentName}] (${p.stopReason})`)
      })
      .on(EventType.WORKFLOW_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_START]
        this.print(e, `▶ workflow:start ${p.workflowId.slice(0, 8)}`)
      })
      .on(EventType.WORKFLOW_STEP_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_START]
        this.print(e, `  workflow:step:start ${p.step}`)
      })
      .on(EventType.WORKFLOW_STEP_DONE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_DONE]
        this.print(e, `  workflow:step:done ${p.step} → ${p.result}`)
      })
      .on(EventType.WORKFLOW_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_COMPLETE]
        this.print(e, `■ workflow:complete (${p.totalSteps} steps)`)
      })
      .on(EventType.WORKFLOW_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.WORKFLOW_ERROR]
        this.print(e, `✗ workflow:error ${p.error.message}`)
      })
      .on(EventType.RUNTIME_STOP, (e) => this.print(e, '■ runtime:stop'))
      .on(EventType.MODEL_REQUEST, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_REQUEST]
        this.print(e, `    model:request ${p.modelId}`)
      })
      .on(EventType.MODEL_RESPONSE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
        this.print(e, `    model:response ← ${p.durationMs}ms`)
      })
      .on(EventType.TOOL_START, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_START]
        const args = this.summarizeArgs(p.args)
        this.print(e, `    tool:start ${p.toolName}${args}`)
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        this.print(e, `    tool:complete → ${p.toolName} (${p.durationMs}ms)`)
      })
      .on(EventType.TOOL_ERROR, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.TOOL_ERROR]
        this.print(e, `    tool:error ✗ ${p.toolName}: ${p.error.message}`)
      })

    this.registry.attach(bus)
  }

  private print(event: Event, label: string): void {
    const time = event.metadata.timestamp.slice(11, 19)
    console.log(`[${time}] ${label}`)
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
