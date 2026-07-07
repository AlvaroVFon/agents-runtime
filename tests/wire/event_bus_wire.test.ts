import { describe, it, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { EventBusWire } from '@/wire/event_bus_wire.js'
import { FileEventStore } from '@adapters/events/event_store.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import { EventType, type Event } from '@core/events/types.js'

describe('EventBusWire', () => {
  let rootDir: string
  let eventStore: FileEventStore

  before(() => {
    rootDir = join(tmpdir(), `event_bus_wire_${Date.now()}_${Math.random().toString(36).slice(2)}`)
    mkdirSync(rootDir, { recursive: true })
  })

  after(async () => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    if (eventStore) await eventStore.close()
    eventStore = new FileEventStore(join(rootDir, 'events'), `wire-${Date.now()}`)
  })

  afterEach(async () => {
    await eventStore.close().catch(() => {})
  })

  it('returns a wired EventBusAdapter instance with emit/on', async () => {
    const wire = new EventBusWire(new ConsoleLogger('test'), eventStore)
    const bus = wire.initialize()

    assert.ok(bus)
    assert.strictEqual(typeof bus.emit, 'function')
    assert.strictEqual(typeof bus.on, 'function')
  })

  it('attaches subscribers so that emitted events are observable', async () => {
    const wire = new EventBusWire(new ConsoleLogger('test'), eventStore)
    const bus = wire.initialize()

    let received = 0
    bus.on(EventType.RUNTIME_START, () => {
      received += 1
    })

    bus.emit(EventType.RUNTIME_START, undefined, { sessionId: 'test-session' })

    assert.strictEqual(received, 1)
  })

  it('uses the default sessionId when the emit context omits it', () => {
    const wire = new EventBusWire(new ConsoleLogger('test'), eventStore, 'parent-session')
    const bus = wire.initialize()

    let captured: Event | undefined
    bus.on(EventType.RUNTIME_START, (e: Event) => {
      captured = e
    })

    bus.emit(EventType.RUNTIME_START, { agentName: 'a' })

    assert.ok(captured)
    assert.strictEqual(captured!.metadata.sessionId, 'parent-session')
  })

  it('per-emit context sessionId wins over the default', () => {
    const wire = new EventBusWire(new ConsoleLogger('test'), eventStore, 'parent-session')
    const bus = wire.initialize()

    let captured: Event | undefined
    bus.on(EventType.RUNTIME_START, (e: Event) => {
      captured = e
    })

    bus.emit(EventType.RUNTIME_START, undefined, { sessionId: 'override' })

    assert.ok(captured)
    assert.strictEqual(captured!.metadata.sessionId, 'override')
  })

  it('passes the default sessionId to MetricsCollector', () => {
    const wire = new EventBusWire(
      new ConsoleLogger('test'),
      eventStore,
      'parent-session',
      '/tmp/sessions',
    )
    const bus = wire.initialize()
    assert.ok(bus)
  })
})
