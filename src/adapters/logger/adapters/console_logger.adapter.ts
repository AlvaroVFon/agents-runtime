import type { Logger, LogLevel } from '@/core/logger/logger.interface.js'

export class ConsoleLogger implements Logger {
  private readonly module: string

  constructor(module?: string) {
    this.module = module ?? 'root'
  }

  debug(message: string, ...args: unknown[]): void {
    console.debug(this.format('debug', message), ...args)
  }

  info(message: string, ...args: unknown[]): void {
    console.info(this.format('info', message), ...args)
  }

  warn(message: string, ...args: unknown[]): void {
    console.warn(this.format('warn', message), ...args)
  }

  error(message: string, ...args: unknown[]): void {
    console.error(this.format('error', message), ...args)
  }

  child(module: string): Logger {
    return new ConsoleLogger(`${this.module}:${module}`)
  }

  private format(level: LogLevel, message: string): string {
    const timestamp = new Date().toISOString()
    return `[${timestamp}] [${level.toUpperCase()}] [${this.module}] ${message}`
  }
}
