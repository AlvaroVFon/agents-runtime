import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import type {
  Event,
  EventHandler,
  EventMetadata,
  EventMiddleware,
  EventType,
  EventPayloads,
} from '@/core/events/types.js'
import type { EventStore } from '@/core/events/event_store.interface.js'
import type { Disposable, EventBus, EventContext } from '@/core/events/event_bus.interface.js'
import type { Logger } from '@/libs/logger/logger.interface.js'

export const EVENT_BUS_DEFAULT_MAX_LISTENERS = 100

export interface InMemoryEventBusOptions {
  eventStore?: EventStore
  defaultSessionId?: string
  maxListeners?: number
  logger: Logger
}

export class InMemoryEventBus implements EventBus {
  private readonly emitter = new EventEmitter()
  private readonly middlewares: EventMiddleware[] = []
  private readonly wrappedHandlers = new Map<EventHandler, EventHandler>()
  private sequence = 0
  private readonly eventStore: EventStore | undefined
  private readonly defaultSessionId: string | undefined
  private readonly logger: Logger

  constructor(options: InMemoryEventBusOptions) {
    this.eventStore = options.eventStore
    this.defaultSessionId = options.defaultSessionId
    this.logger = options.logger
    this.emitter.setMaxListeners(options.maxListeners ?? EVENT_BUS_DEFAULT_MAX_LISTENERS)
  }

  emit<E extends EventType>(type: E, payload?: EventPayloads[E], context?: EventContext): void {
    const event = {
      type,
      metadata: this.createMetadata(context),
      payload,
    } as Event

    if (!this.runMiddleware(event)) return

    this.eventStore?.push(event)

    this.emitter.emit(type, event)
  }

  on<E extends Event>(type: E['type'], handler: EventHandler<E>): Disposable {
    const wrapped = this.wrapHandler(handler as EventHandler)
    this.wrappedHandlers.set(handler as EventHandler, wrapped)
    this.emitter.on(type, wrapped)
    return {
      [Symbol.dispose]: () => {
        this.off(type, handler as EventHandler<E>)
      },
    }
  }

  once<E extends Event>(type: E['type'], handler: EventHandler<E>): Disposable {
    const wrapped = this.wrapHandler(handler as EventHandler)
    this.wrappedHandlers.set(handler as EventHandler, wrapped)
    this.emitter.once(type, wrapped)
    return {
      [Symbol.dispose]: () => {
        this.off(type, handler as EventHandler<E>)
      },
    }
  }

  off<E extends Event>(type: E['type'], handler: EventHandler<E>): void {
    const wrapped = this.wrappedHandlers.get(handler as EventHandler)
    if (wrapped) {
      this.emitter.off(type, wrapped)
      this.wrappedHandlers.delete(handler as EventHandler)
    } else {
      this.emitter.off(type, handler as (...args: unknown[]) => void)
    }
  }

  removeAllListeners(type?: EventType): void {
    if (type) {
      this.emitter.removeAllListeners(type)
    } else {
      this.emitter.removeAllListeners()
    }
  }

  use(middleware: EventMiddleware): Disposable {
    this.middlewares.push(middleware)
    return {
      [Symbol.dispose]: () => {
        const index = this.middlewares.indexOf(middleware)
        if (index !== -1) {
          this.middlewares.splice(index, 1)
        }
      },
    }
  }

  getStore(): EventStore | undefined {
    return this.eventStore
  }

  private createMetadata(context?: EventContext): EventMetadata {
    const metadata: EventMetadata = {
      traceId: context?.traceId ?? randomUUID(),
      spanId: randomUUID(),
      timestamp: new Date().toISOString(),
      sequence: ++this.sequence,
    }
    const sessionId = context?.sessionId ?? this.defaultSessionId
    if (sessionId !== undefined) {
      metadata.sessionId = sessionId
    }
    return metadata
  }

  private runMiddleware(event: Event): boolean {
    let cancelled = false

    const run = (index: number): void => {
      const middleware = this.middlewares[index]
      if (!middleware) return

      let nextCalled = false
      middleware(event, () => {
        nextCalled = true
        run(index + 1)
      })

      if (!nextCalled) {
        cancelled = true
      }
    }

    run(0)
    return !cancelled
  }

  private wrapHandler(handler: EventHandler): EventHandler {
    return (event: Event) => {
      try {
        const result = handler(event)
        if (result instanceof Promise) {
          result.catch((err: unknown) => {
            this.logger.error('[EventBus] Unhandled async handler error:', err)
          })
        }
      } catch (err) {
        this.logger.error('[EventBus] Unhandled handler error:', err)
      }
    }
  }
}
