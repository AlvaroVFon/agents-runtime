import type { Event, EventHandler, EventMiddleware, EventType, EventPayloads } from './types.js'
import type { EventStore } from './event_store.interface.js'

export interface Disposable {
  [Symbol.dispose](): void
}

export interface EventContext {
  traceId?: string
  sessionId?: string
}

export interface EventBus {
  emit<E extends EventType>(type: E, payload?: EventPayloads[E], context?: EventContext): void
  on<E extends Event>(type: E['type'], handler: EventHandler<E>): Disposable
  once<E extends Event>(type: E['type'], handler: EventHandler<E>): Disposable
  off<E extends Event>(type: E['type'], handler: EventHandler<E>): void
  removeAllListeners(type?: EventType): void
  use(middleware: EventMiddleware): Disposable
  getStore(): EventStore | undefined
}
