import type { Logger, LogLevel } from '@core/logger/logger_interface.js'

export class ConsoleLogger implements Logger {
  private readonly module: string
  private readonly silent: boolean

  constructor(module?: string, silent?: boolean) {
    this.module = module ?? 'root'
    this.silent = silent ?? false
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.silent) return
    console.debug(this.format('debug', message), ...args)
  }

  info(message: string, ...args: unknown[]): void {
    if (this.silent) return
    console.info(this.format('info', message), ...args)
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.silent) return
    console.warn(this.format('warn', message), ...args)
  }

  error(message: string, ...args: unknown[]): void {
    if (this.silent) return
    console.error(this.format('error', message), ...args)
  }

  child(module: string): Logger {
    return new ConsoleLogger(`${this.module}:${module}`, this.silent)
  }

  private format(level: LogLevel, message: string): string {
    const timestamp = new Date().toISOString()
    return `[${timestamp}] [${level.toUpperCase()}] [${this.module}] ${message}`
  }
}
