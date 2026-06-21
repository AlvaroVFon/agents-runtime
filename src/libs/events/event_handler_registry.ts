import type { EventHandler, EventType } from '@/core/events/types.js'
import type { Disposable } from '@/core/events/event_bus.interface.js'

interface Registration {
  type: EventType
  handler: EventHandler
}

export class EventHandlerRegistry {
  private readonly registrations: Registration[] = []

  on(type: EventType, handler: EventHandler): this
  on(type: EventType, handlers: EventHandler[]): this
  on(type: EventType, handlerOrHandlers: EventHandler | EventHandler[]): this {
    const handlers = Array.isArray(handlerOrHandlers) ? handlerOrHandlers : [handlerOrHandlers]
    for (const handler of handlers) {
      this.registrations.push({ type, handler })
    }
    return this
  }

  attach(bus: { on: (type: EventType, handler: EventHandler) => Disposable }): Disposable {
    const disposables = this.registrations.map((r) => bus.on(r.type, r.handler))
    return {
      [Symbol.dispose]: () => {
        for (const d of disposables) {
          d[Symbol.dispose]()
        }
      },
    }
  }
}
