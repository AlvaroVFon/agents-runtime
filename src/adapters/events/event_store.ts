import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { finished } from 'node:stream/promises'
import type { Event } from '@core/events/types.js'
import type { EventStore } from '@core/events/event_store_interface.js'

export class FileEventStore implements EventStore {
  private readonly baseDir: string
  private readonly sessionId: string
  private stream: ReturnType<typeof createWriteStream> | undefined
  private count: number = 0

  constructor(baseDir: string, sessionId: string) {
    this.baseDir = resolve(baseDir)
    this.sessionId = sessionId
  }

  get size(): number {
    return this.count
  }

  push(event: Event): void {
    this.ensureStream()
    const line = JSON.stringify(event, FileEventStore.errorSerializer) + '\n'
    this.stream!.write(line)
    this.count++
  }

  async close(): Promise<void> {
    if (!this.stream) return
    this.stream.end()
    await finished(this.stream)
    this.stream = undefined
  }

  private ensureStream(): void {
    if (this.stream) return
    this.ensureDir()
    const filePath = join(this.baseDir, `${this.sessionId}.jsonl`)
    this.stream = createWriteStream(filePath, { flags: 'a' })
  }

  private ensureDir(): void {
    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true })
    }
  }

  private static errorSerializer(_key: string, value: unknown): unknown {
    if (value instanceof Error) {
      return { message: value.message, name: value.name, stack: value.stack }
    }
    return value
  }
}
