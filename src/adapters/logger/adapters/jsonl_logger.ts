import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import type { Logger, LogLevel } from '@core/logger/logger_interface.js'

interface JsonlLogEntry {
  timestamp: string
  level: string
  module: string
  message: string
  session?: string
  args?: unknown[]
}

export interface JsonlLoggerOptions {
  filePath?: string
  sessionId?: string
  module?: string
  logsDir?: string
  silent?: boolean
}

export class JsonlLogger implements Logger {
  private readonly filePath: string
  private readonly module: string
  private readonly sessionId: string | undefined
  private readonly silent: boolean
  private stream: ReturnType<typeof createWriteStream> | undefined

  constructor(options?: JsonlLoggerOptions) {
    this.module = options?.module ?? 'root'
    this.sessionId = options?.sessionId
    this.silent = options?.silent ?? false

    if (options?.filePath) {
      this.filePath = resolve(options.filePath)
    } else if (options?.sessionId) {
      this.filePath = resolve(`logs/session_${options.sessionId}/events.jsonl`)
    } else if (options?.logsDir) {
      this.filePath = resolve(options.logsDir, 'agent-runtime.jsonl')
    } else {
      this.filePath = resolve('logs/agent-runtime.jsonl')
    }
  }

  debug(message: string, ...args: unknown[]): void {
    this.write('debug', message, args)
  }

  info(message: string, ...args: unknown[]): void {
    this.write('info', message, args)
  }

  warn(message: string, ...args: unknown[]): void {
    this.write('warn', message, args)
  }

  error(message: string, ...args: unknown[]): void {
    this.write('error', message, args)
  }

  child(module: string): Logger {
    return new JsonlLogger({
      filePath: this.filePath,
      ...(this.sessionId !== undefined && { sessionId: this.sessionId }),
      module: `${this.module}:${module}`,
      silent: this.silent,
    })
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.stream) {
        resolve()
        return
      }
      this.stream.end(resolve)
      this.stream = undefined
    })
  }

  private write(level: LogLevel, message: string, args: unknown[]): void {
    if (this.silent) return
    const entry: JsonlLogEntry = {
      timestamp: new Date().toISOString(),
      level: level.toUpperCase(),
      module: this.module,
      message: message,
      ...(this.sessionId !== undefined && { session: this.sessionId }),
      ...(args.length > 0 && { args }),
    }

    const line = JSON.stringify(entry) + '\n'
    this.getOrCreateStream().write(line)
  }

  private getOrCreateStream(): ReturnType<typeof createWriteStream> {
    if (!this.stream) {
      this.ensureDir()
      this.stream = createWriteStream(this.filePath, { flags: 'a' })
      this.stream.on('error', (err) => {
        console.error('[JsonlLogger] stream error:', err)
      })
    }
    return this.stream
  }

  private ensureDir() {
    const dir = dirname(this.filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
  }
}
