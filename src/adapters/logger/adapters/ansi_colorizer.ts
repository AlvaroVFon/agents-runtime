import type { LogLevel } from '@core/logger/logger_interface.js'
import type { Colorizer, EventFamily } from '@core/logger/colorizer_interface.js'

const RESET = '\x1b[0m'
const DIM = '\x1b[2m'
const DEBUG = '\x1b[90m'
const INFO = '\x1b[36m'
const WARN = '\x1b[33m'
const ERROR = '\x1b[31m'
const MODULE = '\x1b[35m'

const CALL_TYPE_COLORS: Record<string, string> = {
  runtime: '\x1b[1;37m',
  agent: '\x1b[32m',
  workflow: '\x1b[34m',
  model: '\x1b[35m',
  tool: '\x1b[36m',
  state: '\x1b[33m',
  context: '\x1b[90m',
}

const ACTION_COLORS: Record<string, string> = {
  start: '\x1b[32m',
  stop: '\x1b[32m',
  complete: '\x1b[32m',
  done: '\x1b[32m',
  error: '\x1b[31m',
  step: '\x1b[34m',
  request: '\x1b[34m',
  response: '\x1b[36m',
  switch: '\x1b[33m',
  change: '\x1b[33m',
  snapshot: '\x1b[2m',
  trim: '\x1b[2m',
  status: '\x1b[2m',
}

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

  callType(s: string, family: EventFamily): string {
    if (!this.enabled) return s
    const color = CALL_TYPE_COLORS[family] ?? '\x1b[37m'
    return `${color}${s}${RESET}`
  }

  eventAction(s: string, action: string): string {
    if (!this.enabled) return s
    const terminal = action.includes(':') ? action.split(':').pop()! : action
    const color = ACTION_COLORS[terminal]
    if (!color) return `${RESET}${s}${RESET}`
    return `${color}${s}${RESET}`
  }

  eventPayload(s: string): string {
    if (!this.enabled) return s
    return `${DIM}${s}${RESET}`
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
