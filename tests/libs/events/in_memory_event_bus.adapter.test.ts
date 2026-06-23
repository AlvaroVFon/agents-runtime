import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert'

import { InMemoryEventBus } from '@/libs/events/in_memory_event_bus.adapter.js'
import {
  EVENT_BUS_DEFAULT_MAX_LISTENERS,
  type InMemoryEventBusOptions,
} from '@/libs/events/in_memory_event_bus.adapter.js'
import { InMemoryEventStore } from '@/libs/events/event_store.adapter.js'
import { EventType } from '@/core/events/types.js'
import type { Event, EventMetadata } from '@/core/events/types.js'
import type { Logger } from '@/libs/logger/logger.interface.js'

const testLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => testLogger,
}

function createBus(options?: Partial<InMemoryEventBusOptions>): InMemoryEventBus {
  return new InMemoryEventBus({ logger: testLogger, ...options })
}

function createEvent(type: EventType = EventType.RUNTIME_START, overrides?: Partial<Event>): Event {
  return {
    type,
    metadata: {
      traceId: 'trace-1',
      spanId: 'span-1',
      timestamp: new Date().toISOString(),
      sequence: 0,
    },
    ...overrides,
  }
}

describe('InMemoryEventBus', () => {
  let bus: InMemoryEventBus

  beforeEach(() => {
    bus = createBus()
  })

  afterEach(() => {
    mock.reset()
  })

  describe('emit / on', () => {
    it('calls handler when event is emitted', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (event) => {
        events.push(event)
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(events.length, 1)
      assert.strictEqual(events[0]!.type, EventType.RUNTIME_START)
    })

    it('does not call handler for different event type', () => {
      let called = false
      bus.on(EventType.RUNTIME_STOP, () => {
        called = true
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(called, false)
    })

    it('calls multiple handlers for the same event', () => {
      let count = 0
      bus.on(EventType.RUNTIME_START, () => {
        count++
      })
      bus.on(EventType.RUNTIME_START, () => {
        count++
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(count, 2)
    })
  })

  describe('off', () => {
    it('removes handler and stops receiving events', () => {
      let count = 0
      const handler = () => {
        count++
      }

      bus.on(EventType.RUNTIME_START, handler)
      bus.emit(createEvent(EventType.RUNTIME_START))
      assert.strictEqual(count, 1)

      bus.off(EventType.RUNTIME_START, handler)
      bus.emit(createEvent(EventType.RUNTIME_START))
      assert.strictEqual(count, 1)
    })

    it('does not throw when removing unregistered handler', () => {
      const handler = () => {}
      bus.on(EventType.RUNTIME_START, () => {})

      assert.doesNotThrow(() => {
        bus.off(EventType.RUNTIME_START, handler)
      })
    })
  })

  describe('once', () => {
    it('only fires once', () => {
      let count = 0
      bus.once(EventType.RUNTIME_START, () => {
        count++
      })

      bus.emit(createEvent(EventType.RUNTIME_START))
      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(count, 1)
    })

    it('returns Disposable that prevents the handler', () => {
      let count = 0
      const handler = () => {
        count++
      }
      const disposable = bus.once(EventType.RUNTIME_START, handler)

      disposable[Symbol.dispose]()
      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(count, 0)
    })
  })

  describe('Disposable from on()', () => {
    it('cleans up handler when disposed', () => {
      let count = 0
      const handler = () => {
        count++
      }
      const disposable = bus.on(EventType.RUNTIME_START, handler)

      bus.emit(createEvent(EventType.RUNTIME_START))
      assert.strictEqual(count, 1)

      disposable[Symbol.dispose]()
      bus.emit(createEvent(EventType.RUNTIME_START))
      assert.strictEqual(count, 1)
    })
  })

  describe('removeAllListeners', () => {
    it('removes all handlers for specific type', () => {
      let startCount = 0
      let stopCount = 0
      bus.on(EventType.RUNTIME_START, () => {
        startCount++
      })
      bus.on(EventType.RUNTIME_STOP, () => {
        stopCount++
      })

      bus.removeAllListeners(EventType.RUNTIME_START)
      bus.emit(createEvent(EventType.RUNTIME_START))
      bus.emit(createEvent(EventType.RUNTIME_STOP))

      assert.strictEqual(startCount, 0)
      assert.strictEqual(stopCount, 1)
    })

    it('removes all handlers when called without type', () => {
      let count = 0
      bus.on(EventType.RUNTIME_START, () => {
        count++
      })
      bus.on(EventType.RUNTIME_STOP, () => {
        count++
      })

      bus.removeAllListeners()
      bus.emit(createEvent(EventType.RUNTIME_START))
      bus.emit(createEvent(EventType.RUNTIME_STOP))

      assert.strictEqual(count, 0)
    })
  })

  describe('metadata enrichment', () => {
    it('adds sequence number starting from 1', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(createEvent(EventType.RUNTIME_START))
      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(events[0]!.metadata.sequence, 1)
      assert.strictEqual(events[1]!.metadata.sequence, 2)
    })

    it('generates traceId and spanId if not provided', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      const event = createEvent(EventType.RUNTIME_START, {
        metadata: {} as EventMetadata,
      })
      bus.emit(event)

      assert.ok(events[0]!.metadata.traceId)
      assert.ok(events[0]!.metadata.spanId)
      assert.ok(events[0]!.metadata.timestamp)
    })

    it('preserves provided traceId and spanId', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(
        createEvent(EventType.RUNTIME_START, {
          metadata: {
            traceId: 'custom-trace',
            spanId: 'custom-span',
            timestamp: '',
            sequence: 0,
          },
        }),
      )

      assert.strictEqual(events[0]!.metadata.traceId, 'custom-trace')
      assert.strictEqual(events[0]!.metadata.spanId, 'custom-span')
    })
  })

  describe('middleware', () => {
    it('intercepts event before handlers', () => {
      const order: string[] = []
      bus.use((_event, next) => {
        order.push('middleware')
        next()
      })
      bus.on(EventType.RUNTIME_START, () => {
        order.push('handler')
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.deepStrictEqual(order, ['middleware', 'handler'])
    })

    it('can stop propagation by not calling next', () => {
      let called = false
      bus.use((_event, _next) => {
        // do not call next()
      })
      bus.on(EventType.RUNTIME_START, () => {
        called = true
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(called, false)
    })

    it('supports multiple middlewares in order', () => {
      const order: string[] = []
      bus.use((_event, next) => {
        order.push('m1')
        next()
      })
      bus.use((_event, next) => {
        order.push('m2')
        next()
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.deepStrictEqual(order, ['m1', 'm2'])
    })

    it('Disposable removes middleware', () => {
      let called = false
      const middleware = (_event: Event, next: () => void) => {
        called = true
        next()
      }
      const disposable = bus.use(middleware)

      disposable[Symbol.dispose]()
      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(called, false)
    })
  })

  describe('EventStore integration', () => {
    it('pushes events to store when configured', () => {
      const store = new InMemoryEventStore(10)
      const busWithStore = createBus({ eventStore: store })

      busWithStore.emit(createEvent(EventType.RUNTIME_START))
      busWithStore.emit(createEvent(EventType.RUNTIME_STOP))

      assert.strictEqual(store.size, 2)
    })

    it('getStore returns configured store', () => {
      const store = new InMemoryEventStore()
      const busWithStore = createBus({ eventStore: store })

      assert.strictEqual(busWithStore.getStore(), store)
    })

    it('getStore returns undefined when no store configured', () => {
      assert.strictEqual(bus.getStore(), undefined)
    })

    it('store records events after middleware', () => {
      const store = new InMemoryEventStore(10)
      const busWithStore = createBus({ eventStore: store })
      let middlewareRan = false

      busWithStore.use((_event, next) => {
        middlewareRan = true
        next()
      })
      busWithStore.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(middlewareRan, true)
      assert.strictEqual(store.size, 1)
    })
  })

  describe('async handlers', () => {
    it('does not block emit for async handlers', async () => {
      let resolved = false
      bus.on(EventType.RUNTIME_START, async () => {
        await new Promise((r) => setTimeout(r, 10))
        resolved = true
      })

      bus.emit(createEvent(EventType.RUNTIME_START))

      assert.strictEqual(resolved, false)
      // Small wait to let the async handler complete
      await new Promise((r) => setTimeout(r, 20))
      assert.strictEqual(resolved, true)
    })
  })

  describe('default sessionId', () => {
    it('adds sessionId to metadata when configured', () => {
      const busWithSession = createBus({ defaultSessionId: 'sess-1' })
      const events: Event[] = []
      busWithSession.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      busWithSession.emit(
        createEvent(EventType.RUNTIME_START, {
          metadata: { traceId: 't', spanId: 's', timestamp: '', sequence: 0 },
        }),
      )

      assert.strictEqual(events[0]!.metadata.sessionId, 'sess-1')
    })

    it('event-level sessionId overrides default', () => {
      const busWithSession = createBus({ defaultSessionId: 'default' })
      const events: Event[] = []
      busWithSession.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      busWithSession.emit(
        createEvent(EventType.RUNTIME_START, {
          metadata: { traceId: 't', spanId: 's', timestamp: '', sequence: 0, sessionId: 'custom' },
        }),
      )

      assert.strictEqual(events[0]!.metadata.sessionId, 'custom')
    })
  })

  describe('maxListeners', () => {
    it('exports a default of 100', () => {
      assert.strictEqual(EVENT_BUS_DEFAULT_MAX_LISTENERS, 100)
    })

    it('accepts a custom value', () => {
      assert.doesNotThrow(() => createBus({ maxListeners: 5 }))
    })

    it('falls back to default when not provided', () => {
      assert.doesNotThrow(() => createBus())
    })
  })
})
