import type { Logger, LogLevel } from '@core/logger/logger_interface.js'
import type { Colorizer } from '@core/logger/colorizer_interface.js'
import { AutoColorizer } from '@core/logger/auto_colorizer.js'

export class ConsoleLogger implements Logger {
  private readonly module: string
  private readonly silent: boolean
  private readonly colorizer: Colorizer

  constructor(module?: string, silent?: boolean, colorizer?: Colorizer) {
    this.module = module ?? 'root'
    this.silent = silent ?? false
    this.colorizer = colorizer ?? AutoColorizer.resolve()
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
    return new ConsoleLogger(`${this.module}:${module}`, this.silent, this.colorizer)
  }

  private format(level: LogLevel, message: string): string {
    const ts = this.colorizer.dim(`[${new Date().toISOString()}]`)
    const lvl = this.colorizer.level(`[${level.toUpperCase()}]`, level)
    const mod = this.colorizer.module(`[${this.module}]`)
    return `${ts} ${lvl} ${mod} ${message}`
  }
}
