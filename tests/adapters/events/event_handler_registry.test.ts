import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

import { EventHandlerRegistry } from '@/adapters/events/event_handler_registry.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { EventBusAdapter } from '@/adapters/events/event_bus.adapter.js'
import { EventType } from '@/core/events/types.js'
import type { Event } from '@/core/events/types.js'

describe('EventHandlerRegistry', () => {
  let bus: EventBusAdapter
  let registry: EventHandlerRegistry

  beforeEach(() => {
    bus = new EventBusAdapter({
      logger: new ConsoleLogger('test'),
    })
    registry = new EventHandlerRegistry()
  })

  it('attaches single handler', () => {
    const events: Event[] = []
    registry.on(EventType.RUNTIME_START, (e) => {
      events.push(e)
    })

    using _ = registry.attach(bus)
    bus.emit(EventType.RUNTIME_START)

    assert.strictEqual(events.length, 1)
  })

  it('attaches multiple handlers for different types', () => {
    const startEvents: Event[] = []
    const stopEvents: Event[] = []
    registry
      .on(EventType.RUNTIME_START, (e) => {
        startEvents.push(e)
      })
      .on(EventType.RUNTIME_STOP, (e) => {
        stopEvents.push(e)
      })

    using _ = registry.attach(bus)
    bus.emit(EventType.RUNTIME_START)
    bus.emit(EventType.RUNTIME_STOP)

    assert.strictEqual(startEvents.length, 1)
    assert.strictEqual(stopEvents.length, 1)
  })

  it('attaches array of handlers for same type', () => {
    let count1 = 0
    let count2 = 0
    registry.on(EventType.RUNTIME_START, [
      () => {
        count1++
      },
      () => {
        count2++
      },
    ])

    using _ = registry.attach(bus)
    bus.emit(EventType.RUNTIME_START)

    assert.strictEqual(count1, 1)
    assert.strictEqual(count2, 1)
  })

  it('dispose detaches all handlers', () => {
    let count = 0
    registry.on(EventType.RUNTIME_START, () => {
      count++
    })

    const disposable = registry.attach(bus)
    bus.emit(EventType.RUNTIME_START)
    assert.strictEqual(count, 1)

    disposable[Symbol.dispose]()
    bus.emit(EventType.RUNTIME_START)
    assert.strictEqual(count, 1)
  })

  it('chaining works with on().on()', () => {
    const types: EventType[] = []
    registry
      .on(EventType.RUNTIME_START, (e) => {
        types.push(e.type)
      })
      .on(EventType.RUNTIME_STOP, (e) => {
        types.push(e.type)
      })

    using _ = registry.attach(bus)
    bus.emit(EventType.RUNTIME_START)
    bus.emit(EventType.RUNTIME_STOP)

    assert.deepStrictEqual(types, [EventType.RUNTIME_START, EventType.RUNTIME_STOP])
  })

  it('works with using declaration', () => {
    let count = 0
    registry.on(EventType.RUNTIME_START, () => {
      count++
    })

    {
      using _ = registry.attach(bus)
      bus.emit(EventType.RUNTIME_START)
      assert.strictEqual(count, 1)
    }

    bus.emit(EventType.RUNTIME_START)
    assert.strictEqual(count, 1)
  })
})
