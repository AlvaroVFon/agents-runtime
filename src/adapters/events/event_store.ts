import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { finished } from 'node:stream/promises'
import type { Event } from '@core/events/types.js'
import type { EventStore } from '@core/events/event_store_interface.js'

export class FileEventStore implements EventStore {
  private readonly baseDir: string
  private readonly sessionId: string
  private readonly streams: Map<string, ReturnType<typeof createWriteStream>>
  private count: number = 0

  constructor(baseDir: string, sessionId: string) {
    this.baseDir = resolve(baseDir)
    this.sessionId = sessionId
    this.streams = new Map()
  }

  get size(): number {
    return this.count
  }

  push(event: Event): void {
    const traceId = event.metadata.traceId ?? 'no-trace'
    const key = `${this.sessionId}-${traceId}`
    const filePath = this.filePathFor(key)

    let stream = this.streams.get(key)
    if (!stream) {
      this.ensureDir()
      stream = createWriteStream(filePath, { flags: 'a' })
      this.streams.set(key, stream)
    }
    const line = JSON.stringify(event, FileEventStore.errorSerializer) + '\n'
    stream.write(line)

    this.count++
  }

  async close(): Promise<void> {
    for (const [, stream] of this.streams) {
      stream.end()
      await finished(stream)
    }
    this.streams.clear()
  }

  private filePathFor(key: string): string {
    return join(this.baseDir, `${key}.jsonl`)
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
