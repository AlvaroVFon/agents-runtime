import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync } from 'node:fs'

import { FileEventStore } from '@adapters/events/event_store.js'
import { EventType } from '@core/events/types.js'
import type { Event } from '@core/events/types.js'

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
  let baseDir: string
  let sessionId: string
  let store: FileEventStore
  let eventPath: string

  beforeEach(() => {
    baseDir = mkdtempSync(join(tmpdir(), 'event_store_test_'))
    sessionId = `test-${Date.now()}-${Math.random().toString(36).slice(2)}`
    store = new FileEventStore(join(baseDir, 'events'), sessionId)
    eventPath = join(baseDir, 'events', `${sessionId}-trace-1.jsonl`)
  })

  afterEach(async () => {
    await store.close().catch(() => {})
    await unlink(eventPath).catch(() => {})
  })

  it('starts empty', () => {
    assert.strictEqual(store.size, 0)
  })

  it('stores pushed events', () => {
    const event = createEvent()
    store.push(event)

    assert.strictEqual(store.size, 1)
  })

  it('returns events in FIFO order', () => {
    const e1 = createEvent(EventType.RUNTIME_START)
    const e2 = createEvent(EventType.RUNTIME_STOP)
    e2.metadata.sequence = 2

    store.push(e1)
    store.push(e2)

    assert.strictEqual(store.size, 2)
  })

  it('persists events to file', async () => {
    store.push(createEvent(EventType.RUNTIME_START))
    await store.close()

    const content = await readFile(eventPath, 'utf-8')
    const lines = content.trim().split('\n')
    assert.strictEqual(lines.length, 1)
    assert.strictEqual(JSON.parse(lines[0]!).type, 'runtime:start')
  })

  it('persists multiple events in order', async () => {
    store.push(createEvent(EventType.RUNTIME_START))
    store.push(createEvent(EventType.TOOL_START))
    store.push(createEvent(EventType.RUNTIME_STOP))
    await store.close()

    const content = await readFile(eventPath, 'utf-8')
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

    const content = await readFile(eventPath, 'utf-8')
    const parsed = JSON.parse(content.trim())
    assert.strictEqual(parsed.payload.error.message, 'command failed')
  })
})
