import type { Event, EventType } from './types.js'

export interface EventStore {
  readonly size: number
  push(event: Event): void
  getAll(): Event[]
  getByType(type: EventType): Event[]
  clear(): void
}

export const EVENT_STORE_DEFAULT_MAX = 1_000
