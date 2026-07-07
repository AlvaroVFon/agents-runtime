import type { Event } from './types.js'

export interface EventStore {
  readonly size: number
  push(event: Event): void
}
