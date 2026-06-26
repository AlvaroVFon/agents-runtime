import { describe, it } from 'node:test'
import assert from 'node:assert'

import { InMemoryEventStore } from '@/adapters/events/event_store.adapter.js'
import { EventType } from '@/core/events/types.js'
import { EVENT_STORE_DEFAULT_MAX } from '@/core/events/event_store.interface.js'
import type { Event } from '@/core/events/types.js'

function createEvent(type: EventType = EventType.RUNTIME_START): Event {
  return {
    type,
    metadata: {
      traceId: 'trace-1',
      spanId: 'span-1',
      timestamp: new Date().toISOString(),
      sequence: 1,
    },
  }
}

describe('InMemoryEventStore', () => {
  it('starts empty', () => {
    const store = new InMemoryEventStore()
    assert.strictEqual(store.size, 0)
    assert.deepStrictEqual(store.getAll(), [])
  })

  it('stores pushed events', () => {
    const store = new InMemoryEventStore()
    const event = createEvent()

    store.push(event)

    assert.strictEqual(store.size, 1)
    assert.strictEqual(store.getAll()[0], event)
  })

  it('returns events in FIFO order', () => {
    const store = new InMemoryEventStore(5)
    const e1 = createEvent(EventType.RUNTIME_START)
    const e2 = createEvent(EventType.RUNTIME_STOP)
    e2.metadata.sequence = 2

    store.push(e1)
    store.push(e2)

    const all = store.getAll()
    assert.strictEqual(all.length, 2)
    assert.strictEqual(all[0], e1)
    assert.strictEqual(all[1], e2)
  })

  it('evicts oldest events when full', () => {
    const store = new InMemoryEventStore(3)
    const events = Array.from({ length: 5 }, (_, i) => {
      const e = createEvent(EventType.RUNTIME_STATUS)
      e.metadata.sequence = i + 1
      return e
    })

    for (const e of events) {
      store.push(e)
    }

    assert.strictEqual(store.size, 3)
    const all = store.getAll()
    assert.strictEqual(all.length, 3)
    assert.strictEqual(all[0]!.metadata.sequence, 3)
    assert.strictEqual(all[1]!.metadata.sequence, 4)
    assert.strictEqual(all[2]!.metadata.sequence, 5)
  })

  it('getByType filters correctly', () => {
    const store = new InMemoryEventStore()
    store.push(createEvent(EventType.RUNTIME_START))
    store.push(createEvent(EventType.TOOL_START))
    store.push(createEvent(EventType.RUNTIME_STOP))

    const results = store.getByType(EventType.RUNTIME_START)
    assert.strictEqual(results.length, 1)
    assert.strictEqual(results[0]!.type, EventType.RUNTIME_START)
  })

  it('clear resets store', () => {
    const store = new InMemoryEventStore()
    store.push(createEvent())
    store.push(createEvent())

    store.clear()

    assert.strictEqual(store.size, 0)
    assert.deepStrictEqual(store.getAll(), [])
  })

  it('uses EVENT_STORE_DEFAULT_MAX when no max given', () => {
    const store = new InMemoryEventStore()
    for (let i = 0; i < EVENT_STORE_DEFAULT_MAX + 10; i++) {
      store.push(createEvent(EventType.RUNTIME_STATUS))
    }

    assert.strictEqual(store.size, EVENT_STORE_DEFAULT_MAX)
  })

  it('handles single element buffer', () => {
    const store = new InMemoryEventStore(1)
    const e1 = createEvent(EventType.RUNTIME_START)
    const e2 = createEvent(EventType.RUNTIME_STOP)
    e2.metadata.sequence = 2

    store.push(e1)
    store.push(e2)

    assert.strictEqual(store.size, 1)
    assert.strictEqual(store.getAll()[0]!.type, EventType.RUNTIME_STOP)
  })
})
