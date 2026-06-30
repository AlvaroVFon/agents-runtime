import { EventHandlerRegistry } from '@core/events/event_handler_registry.js'
import { EventType, type EventPayloads } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'

export class StatsCollector {
  modelCalls = 0
  modelTotalLatency = 0
  toolCalls = 0
  toolTotalLatency = 0
  toolErrors = 0
  iterations = 0
  agentSwitches = 0
  workflowSteps = 0
  startTime: number | null = null
  private readonly registry: EventHandlerRegistry

  constructor(bus: EventBus) {
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, () => {
        this.startTime = Date.now()
      })
      .on(EventType.AGENT_STEP, () => {
        this.iterations++
      })
      .on(EventType.AGENT_SWITCH, () => {
        this.agentSwitches++
      })
      .on(EventType.WORKFLOW_STEP_DONE, () => {
        this.workflowSteps++
      })
      .on(EventType.MODEL_RESPONSE, (e) => {
        this.modelCalls++
        this.modelTotalLatency += (
          e.payload as EventPayloads[typeof EventType.MODEL_RESPONSE]
        ).durationMs
      })
      .on(EventType.TOOL_COMPLETE, (e) => {
        this.toolCalls++
        this.toolTotalLatency += (
          e.payload as EventPayloads[typeof EventType.TOOL_COMPLETE]
        ).durationMs
      })
      .on(EventType.TOOL_ERROR, () => {
        this.toolErrors++
      })
      .on(EventType.RUNTIME_STOP, () => {
        this.print()
      })

    this.registry.attach(bus)
  }

  private print(): void {
    const duration =
      this.startTime !== null ? `${((Date.now() - this.startTime) / 1000).toFixed(1)}s` : '-'

    const avgModel =
      this.modelCalls > 0 ? `${(this.modelTotalLatency / this.modelCalls / 1000).toFixed(1)}s` : '-'

    const avgTool =
      this.toolCalls > 0 ? `${(this.toolTotalLatency / this.toolCalls / 1000).toFixed(1)}s` : '-'

    console.log('═══════════════════════════════════')
    console.log(` Duration: ${duration} (${this.iterations} steps)`)
    console.log(` Model:   ${this.modelCalls} calls, avg ${avgModel}`)
    console.log(` Tools:   ${this.toolCalls} calls, avg ${avgTool}, ${this.toolErrors} errors`)
    console.log(` Agents:  ${this.agentSwitches} switches, ${this.workflowSteps} workflow steps`)
    console.log('═══════════════════════════════════')
  }
}
