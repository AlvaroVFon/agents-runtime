import { EventHandlerRegistry } from '@/adapters/events/event_handler_registry.js'
import { EventType, type Event, type EventPayloads } from '@/core/events/types.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'

export class ConsoleEventSubscriber {
  private readonly registry: EventHandlerRegistry

  constructor(bus: EventBus) {
    this.registry = new EventHandlerRegistry()
      .on(EventType.RUNTIME_START, (e) => this.print(e, '▶ runtime:start'))
      .on(EventType.AGENT_STEP, (e) => {
        const p = e.payload as EventPayloads[typeof EventType.AGENT_STEP]
        this.print(e, `  agent:step #${p.step} | ${p.action}`)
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
        this.print(e, `    tool:start ${p.toolName}`)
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
}
