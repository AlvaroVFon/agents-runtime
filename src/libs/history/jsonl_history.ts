import { createWriteStream } from 'node:fs'
import { readFile, unlink } from 'node:fs/promises'
import { finished } from 'node:stream/promises'
import { resolve, dirname } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import type { Logger } from '@/libs/logger/logger.interface.js'
import type { Message } from '@/core/types/message.js'
import type { History } from '@/core/history/history.js'

interface JsonlHistoryEntry {
  ts: string
  tokens: number
  msg: Message
}

export class JsonlHistory implements History {
  private readonly messages_: Message[] = []
  private readonly tokens_: number[] = []
  private readonly filePath: string
  private stream: ReturnType<typeof createWriteStream> | undefined

  constructor(
    private readonly logger: Logger,
    filePath?: string,
  ) {
    this.filePath = filePath ?? resolve('logs/history.jsonl')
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
    await unlink(this.filePath)
  }

  static async load(filePath: string, logger: Logger): Promise<JsonlHistory> {
    const history = new JsonlHistory(logger, filePath)
    if (!existsSync(filePath)) return history

    const content = await readFile(filePath, 'utf-8')
    for (const line of content.split('\n').filter(Boolean)) {
      const entry: JsonlHistoryEntry = JSON.parse(line)
      history.messages_.push(entry.msg)
      history.tokens_.push(entry.tokens)
    }
    return history
  }

  private getOrCreateStream(): ReturnType<typeof createWriteStream> {
    if (!this.stream) {
      this.ensureDir()
      this.stream = createWriteStream(resolve(this.filePath), { flags: 'a' })
      this.stream.on('error', (err) => {
        this.logger.error('[JsonlHistory] stream error:', err)
      })
    }
    return this.stream
  }

  private ensureDir(): void {
    const dir = dirname(this.filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }
}
