import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { EventBusAdapter } from '@adapters/events/event_bus.js'
import {
  EVENT_BUS_DEFAULT_MAX_LISTENERS,
  type EventBusOptions,
} from '@adapters/events/event_bus.js'
import { FileEventStore } from '@adapters/events/event_store.js'
import { EventType } from '@core/events/types.js'
import type { Event } from '@core/events/types.js'
import type { Logger } from '@core/logger/logger_interface.js'

function tmpPath(): string {
  return join(tmpdir(), `eventbus_test_${Date.now()}_${Math.random().toString(36).slice(2)}.jsonl`)
}

const testLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => testLogger,
}

function createBus(options?: Partial<EventBusOptions>): EventBusAdapter {
  return new EventBusAdapter({ logger: testLogger, ...options })
}

describe('EventBusAdapter', () => {
  let bus: EventBusAdapter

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

      bus.emit(EventType.RUNTIME_START)

      assert.strictEqual(events.length, 1)
      assert.strictEqual(events[0]!.type, EventType.RUNTIME_START)
    })

    it('does not call handler for different event type', () => {
      let called = false
      bus.on(EventType.RUNTIME_STOP, () => {
        called = true
      })

      bus.emit(EventType.RUNTIME_START)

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

      bus.emit(EventType.RUNTIME_START)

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
      bus.emit(EventType.RUNTIME_START)
      assert.strictEqual(count, 1)

      bus.off(EventType.RUNTIME_START, handler)
      bus.emit(EventType.RUNTIME_START)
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

      bus.emit(EventType.RUNTIME_START)
      bus.emit(EventType.RUNTIME_START)

      assert.strictEqual(count, 1)
    })

    it('returns Disposable that prevents the handler', () => {
      let count = 0
      const handler = () => {
        count++
      }
      const disposable = bus.once(EventType.RUNTIME_START, handler)

      disposable[Symbol.dispose]()
      bus.emit(EventType.RUNTIME_START)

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

      bus.emit(EventType.RUNTIME_START)
      assert.strictEqual(count, 1)

      disposable[Symbol.dispose]()
      bus.emit(EventType.RUNTIME_START)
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
      bus.emit(EventType.RUNTIME_START)
      bus.emit(EventType.RUNTIME_STOP)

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
      bus.emit(EventType.RUNTIME_START)
      bus.emit(EventType.RUNTIME_STOP)

      assert.strictEqual(count, 0)
    })
  })

  describe('metadata enrichment', () => {
    it('adds sequence number starting from 1', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(EventType.RUNTIME_START)
      bus.emit(EventType.RUNTIME_START)

      assert.strictEqual(events[0]!.metadata.sequence, 1)
      assert.strictEqual(events[1]!.metadata.sequence, 2)
    })

    it('generates traceId and spanId if not provided', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(EventType.RUNTIME_START)

      assert.ok(events[0]!.metadata.traceId)
      assert.ok(events[0]!.metadata.spanId)
      assert.ok(events[0]!.metadata.timestamp)
    })
  })

  describe('EventStore integration', () => {
    const storePaths: string[] = []

    afterEach(async () => {
      for (const p of storePaths) {
        await unlink(p).catch(() => {})
      }
      storePaths.length = 0
    })

    it('pushes events to store when configured', () => {
      const p = tmpPath()
      storePaths.push(p)
      const store = new FileEventStore(p)
      const busWithStore = createBus({ eventStore: store })

      busWithStore.emit(EventType.RUNTIME_START)
      busWithStore.emit(EventType.RUNTIME_STOP)

      assert.strictEqual(store.size, 2)
    })

    it('getStore returns configured store', () => {
      const p = tmpPath()
      storePaths.push(p)
      const store = new FileEventStore(p)
      const busWithStore = createBus({ eventStore: store })

      assert.strictEqual(busWithStore.getStore(), store)
    })

    it('getStore returns undefined when no store configured', () => {
      assert.strictEqual(bus.getStore(), undefined)
    })
  })

  describe('async handlers', () => {
    it('does not block emit for async handlers', async () => {
      let resolved = false
      bus.on(EventType.RUNTIME_START, async () => {
        await new Promise((r) => setTimeout(r, 10))
        resolved = true
      })

      bus.emit(EventType.RUNTIME_START)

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

      busWithSession.emit(EventType.RUNTIME_START)

      assert.strictEqual(events[0]!.metadata.sessionId, 'sess-1')
    })
  })

  describe('parentSpanId', () => {
    it('propagates parentSpanId from context to metadata', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(EventType.RUNTIME_START, undefined, { parentSpanId: 'parent-1' })

      assert.strictEqual(events[0]!.metadata.parentSpanId, 'parent-1')
    })

    it('omits parentSpanId when context does not provide it', () => {
      const events: Event[] = []
      bus.on(EventType.RUNTIME_START, (e) => {
        events.push(e)
      })

      bus.emit(EventType.RUNTIME_START)

      assert.strictEqual(events[0]!.metadata.parentSpanId, undefined)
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
