export interface StateStore {
  get<T>(key: string): T | undefined
  set<T>(key: string, value: T): void
  delete(key: string): void
  has(key: string): boolean
  clear(): void
  snapshot(): Record<string, unknown>
  restore(snapshot: Record<string, unknown>): void
  keys(): string[]
  readonly size: number
}
