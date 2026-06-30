import { createWriteStream } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { finished } from 'node:stream/promises'
import { resolve, dirname } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import type { Logger } from '@core/logger/logger_interface.js'
import type { Message } from '@core/types/message_types.js'
import type { History } from '@core/history/history_interface.js'
import type { ConfigService } from '@core/config/config_interface.js'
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
  private stream: ReturnType<typeof createWriteStream> | undefined

  constructor(
    private readonly logger: Logger,
    private readonly config: ConfigService,
    private readonly sessionId?: string,
    private readonly paths?: RuntimePaths,
  ) {
    this.filePath_ = this.resolveFilePath()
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
    const configured = this.config.get('historyPath')
    if (configured) return resolve(configured)

    const logsDir = this.paths?.logsDir ?? this.config.get('logsDir')
    if (!this.sessionId) return resolve(logsDir, 'unknown.jsonl')

    return resolve(logsDir, `${this.sessionId}.jsonl`)
  }

  private getOrCreateStream(): ReturnType<typeof createWriteStream> {
    if (!this.stream) {
      this.ensureDir()
      this.stream = createWriteStream(resolve(this.filePath_), { flags: 'a' })
      this.stream.on('error', (err) => {
        this.logger.error('[JsonlHistory] stream error:', err)
      })
    }
    return this.stream
  }

  private ensureDir(): void {
    const dir = dirname(this.filePath_)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }
}
