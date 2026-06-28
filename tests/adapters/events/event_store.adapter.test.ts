import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { FileEventStore } from '@/adapters/events/event_store.adapter.js'
import { EventType } from '@/core/events/types.js'
import type { Event } from '@/core/events/types.js'

function tmpPath(): string {
  return join(
    tmpdir(),
    `event_store_test_${Date.now()}_${Math.random().toString(36).slice(2)}.jsonl`,
  )
}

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

describe('FileEventStore', () => {
  let path: string
  let store: FileEventStore

  beforeEach(() => {
    path = tmpPath()
    store = new FileEventStore(path)
  })

  afterEach(async () => {
    await store.close().catch(() => {})
    await unlink(path).catch(() => {})
  })

  it('starts empty', () => {
    assert.strictEqual(store.size, 0)
    assert.deepStrictEqual(store.getAll(), [])
  })

  it('stores pushed events', () => {
    const event = createEvent()
    store.push(event)

    assert.strictEqual(store.size, 1)
    assert.strictEqual(store.getAll()[0], event)
  })

  it('returns events in FIFO order', () => {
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

  it('getByType filters correctly', () => {
    store.push(createEvent(EventType.RUNTIME_START))
    store.push(createEvent(EventType.TOOL_START))
    store.push(createEvent(EventType.RUNTIME_STOP))

    const results = store.getByType(EventType.RUNTIME_START)
    assert.strictEqual(results.length, 1)
    assert.strictEqual(results[0]!.type, EventType.RUNTIME_START)
  })

  it('clear resets store', () => {
    store.push(createEvent())
    store.push(createEvent())

    store.clear()

    assert.strictEqual(store.size, 0)
    assert.deepStrictEqual(store.getAll(), [])
  })

  it('persists events to file', async () => {
    store.push(createEvent(EventType.RUNTIME_START))
    await store.close()

    const content = await readFile(path, 'utf-8')
    const lines = content.trim().split('\n')
    assert.strictEqual(lines.length, 1)
    assert.strictEqual(JSON.parse(lines[0]!).type, 'runtime:start')
  })

  it('persists multiple events in order', async () => {
    store.push(createEvent(EventType.RUNTIME_START))
    store.push(createEvent(EventType.TOOL_START))
    store.push(createEvent(EventType.RUNTIME_STOP))
    await store.close()

    const content = await readFile(path, 'utf-8')
    const lines = content.trim().split('\n')
    assert.strictEqual(lines.length, 3)
    assert.strictEqual(JSON.parse(lines[0]!).type, 'runtime:start')
    assert.strictEqual(JSON.parse(lines[1]!).type, 'tool:start')
    assert.strictEqual(JSON.parse(lines[2]!).type, 'runtime:stop')
  })

  it('serializes Error objects in payload', async () => {
    store.push({
      type: EventType.TOOL_ERROR,
      metadata: {
        traceId: 'trace-1',
        spanId: 'span-1',
        timestamp: new Date().toISOString(),
        sequence: 1,
      },
      payload: { toolName: 'bash', error: new Error('command failed') },
    })
    await store.close()

    const content = await readFile(path, 'utf-8')
    const parsed = JSON.parse(content.trim())
    assert.strictEqual(parsed.payload.error.message, 'command failed')
  })

  it('handles single element buffer', () => {
    const store2 = new FileEventStore(tmpPath(), 1)
    const e1 = createEvent(EventType.RUNTIME_START)
    const e2 = createEvent(EventType.RUNTIME_STOP)
    e2.metadata.sequence = 2

    store2.push(e1)
    store2.push(e2)

    assert.strictEqual(store2.size, 1)
    assert.strictEqual(store2.getAll()[0]!.type, EventType.RUNTIME_STOP)
  })
})
