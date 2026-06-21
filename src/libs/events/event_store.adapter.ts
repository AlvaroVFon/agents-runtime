import type { Event, EventType } from '@/core/events/types.js'
import type { EventStore } from '@/core/events/event_store.interface.js'
import { EVENT_STORE_DEFAULT_MAX } from '@/core/events/event_store.interface.js'

export class InMemoryEventStore implements EventStore {
  private readonly buffer: Event[]
  private readonly max: number
  private head: number = 0
  private count: number = 0

  constructor(max: number = EVENT_STORE_DEFAULT_MAX) {
    this.max = max
    this.buffer = Array.from<Event>({ length: max })
  }

  get size(): number {
    return this.count
  }

  push(event: Event): void {
    this.buffer[this.head] = event
    this.head = (this.head + 1) % this.max
    if (this.count < this.max) {
      this.count++
    }
  }

  getAll(): Event[] {
    if (this.count === 0) return []
    const result: Event[] = []
    const start = this.count < this.max ? 0 : this.head
    for (let i = 0; i < this.count; i++) {
      const idx = (start + i) % this.max
      const event = this.buffer[idx]
      if (event) result.push(event)
    }
    return result
  }

  getByType(type: EventType): Event[] {
    return this.getAll().filter((e) => e.type === type)
  }

  clear(): void {
    this.head = 0
    this.count = 0
    this.buffer.fill(undefined!)
    // Reset buffer to avoid holding references
    for (let i = 0; i < this.max; i++) {
      this.buffer[i] = undefined as unknown as Event
    }
  }
}
