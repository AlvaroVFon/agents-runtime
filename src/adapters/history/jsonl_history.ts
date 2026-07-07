import { createWriteStream } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { finished } from 'node:stream/promises'
import { resolve, dirname } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import type { Logger } from '@core/logger/logger_interface.js'
import type { Message } from '@core/types/message_types.js'
import type { History } from '@core/history/history_interface.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'

interface JsonlHistoryEntry {
  ts: string
  tokens: number
  msg: Message
}

export class JsonlHistory implements History {
  private readonly messages_: Message[] = []
  private readonly tokens_: number[] = []
  private readonly filePath_: string
  private traceId_: string | null = null
  private stream: ReturnType<typeof createWriteStream> | undefined

  constructor(
    private readonly logger: Logger,
    private readonly paths: RuntimePaths,
    private readonly sessionId: string,
    filePath?: string,
  ) {
    this.filePath_ = filePath ?? this.resolveFilePath()
  }

  get filePath(): string {
    return this.filePath_
  }

  get messages(): readonly Message[] {
    return this.messages_
  }

  get messageTokens(): readonly number[] {
    return this.tokens_
  }

  get totalTokens(): number {
    return this.tokens_.reduce((sum, t) => sum + t, 0)
  }

  get length(): number {
    return this.messages_.length
  }

  beginExecution(traceId: string): void {
    this.messages_.length = 0
    this.tokens_.length = 0
    this.stream?.end()
    this.stream = undefined
    this.traceId_ = traceId
  }

  endExecution(): void {
    if (!this.stream) return
    this.stream.end()
    this.stream = undefined
    // keep messages in memory for the caller to read
  }

  add(message: Message, tokens?: number): void {
    this.messages_.push(message)
    this.tokens_.push(tokens ?? 0)

    const entry: JsonlHistoryEntry = {
      ts: new Date().toISOString(),
      tokens: tokens ?? 0,
      msg: message,
    }

    const line = JSON.stringify(entry) + '\n'
    this.getOrCreateStream().write(line)
  }

  async clear(): Promise<void> {
    this.messages_.length = 0
    this.tokens_.length = 0
    await this.close()
  }

  async close(): Promise<void> {
    if (!this.stream) return
    this.stream.end()
    await finished(this.stream)
    this.stream = undefined
  }

  async delete(): Promise<void> {
    await this.clear()
    await unlink(this.filePath_)
  }

  private resolveFilePath(): string {
    if (this.traceId_) {
      return resolve(this.paths.sessionsDir, 'history', `${this.sessionId}-${this.traceId_}.jsonl`)
    }
    return resolve(this.paths.sessionsDir, 'history', `${this.sessionId}.jsonl`)
  }

  private getOrCreateStream(): ReturnType<typeof createWriteStream> {
    if (!this.stream) {
      const filePath = this.traceId_
        ? resolve(this.paths.sessionsDir, 'history', `${this.sessionId}-${this.traceId_}.jsonl`)
        : this.filePath_
      this.ensureDir(filePath)
      this.stream = createWriteStream(filePath, { flags: 'a' })
      this.stream.on('error', (err) => {
        this.logger.error('[JsonlHistory] stream error:', err)
      })
    }
    return this.stream
  }

  private ensureDir(filePath: string): void {
    const dir = dirname(filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }
}
