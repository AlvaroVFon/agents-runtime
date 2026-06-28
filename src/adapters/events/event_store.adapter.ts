import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { truncate } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { finished } from 'node:stream/promises'
import type { Event, EventType } from '@/core/events/types.js'
import type { EventStore } from '@/core/events/event_store.interface.js'
import { EVENT_STORE_DEFAULT_MAX } from '@/core/events/event_store.interface.js'

export class FileEventStore implements EventStore {
  private readonly buffer: Event[]
  private readonly max: number
  private readonly filePath: string
  private stream: ReturnType<typeof createWriteStream>
  private count: number = 0

  constructor(filePath: string, max: number = EVENT_STORE_DEFAULT_MAX) {
    this.filePath = resolve(filePath)
    this.max = max
    this.buffer = []
    this.ensureDir()
    this.stream = createWriteStream(this.filePath, { flags: 'a' })
  }

  get size(): number {
    return this.count
  }

  push(event: Event): void {
    const line = JSON.stringify(event, FileEventStore.errorSerializer) + '\n'
    this.stream.write(line)

    this.buffer.push(event)
    this.count++
    if (this.buffer.length > this.max) {
      this.buffer.shift()
      this.count = this.max
    }
  }

  getAll(): Event[] {
    return [...this.buffer]
  }

  getByType(type: EventType): Event[] {
    return this.buffer.filter((e) => e.type === type)
  }

  clear(): void {
    this.buffer.length = 0
    this.count = 0
    this.stream.close()
    truncate(this.filePath, 0).catch(() => {})
    this.ensureDir()
    this.stream = createWriteStream(this.filePath, { flags: 'a' })
  }

  private ensureDir(): void {
    const dir = dirname(this.filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }

  async close(): Promise<void> {
    this.stream.end()
    await finished(this.stream)
  }

  private static errorSerializer(_key: string, value: unknown): unknown {
    if (value instanceof Error) {
      return { message: value.message, name: value.name, stack: value.stack }
    }
    return value
  }
}
