import type { StateStore } from '@/core/state/store.interface.js'

export class InMemoryStateStore implements StateStore {
  private readonly store = new Map<string, unknown>()

  get<T>(key: string): T | undefined {
    return this.store.get(key) as T | undefined
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, value)
  }

  delete(key: string): void {
    this.store.delete(key)
  }

  has(key: string): boolean {
    return this.store.has(key)
  }

  clear(): void {
    this.store.clear()
  }

  snapshot(): Record<string, unknown> {
    return Object.fromEntries(this.store)
  }

  restore(snapshot: Record<string, unknown>): void {
    this.store.clear()
    for (const [key, value] of Object.entries(snapshot)) {
      this.store.set(key, value)
    }
  }

  keys(): string[] {
    return Array.from(this.store.keys())
  }

  get size(): number {
    return this.store.size
  }
}
