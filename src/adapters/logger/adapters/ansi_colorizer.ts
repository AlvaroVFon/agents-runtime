import type { LogLevel } from '@core/logger/logger_interface.js'
import type { Colorizer, EventFamily } from '@core/logger/colorizer_interface.js'

const RESET = '\x1b[0m'
const DIM = '\x1b[2m'
const DEBUG = '\x1b[90m'
const INFO = '\x1b[36m'
const WARN = '\x1b[33m'
const ERROR = '\x1b[31m'
const MODULE = '\x1b[35m'
const EVENT_FAMILY = '\x1b[90m'

export class AnsiColorizer implements Colorizer {
  readonly enabled: boolean

  constructor(enabled: boolean) {
    this.enabled = enabled
  }

  level(s: string, level: LogLevel): string {
    if (!this.enabled) return s
    return `${openFor(level)}${s}${RESET}`
  }

  module(s: string): string {
    if (!this.enabled) return s
    return `${DIM}${MODULE}${s}${RESET}`
  }

  dim(s: string): string {
    if (!this.enabled) return s
    return `${DIM}${s}${RESET}`
  }

  eventFamily(s: string, _family: EventFamily): string {
    if (!this.enabled) return s
    return `${EVENT_FAMILY}${s}${RESET}`
  }
}

function openFor(level: LogLevel): string {
  switch (level) {
    case 'debug':
      return DEBUG
    case 'info':
      return INFO
    case 'warn':
      return WARN
    case 'error':
      return ERROR
  }
}
