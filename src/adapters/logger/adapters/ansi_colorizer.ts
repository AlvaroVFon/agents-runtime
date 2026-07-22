import type { LogLevel } from '@core/logger/logger_interface.js'
import type { Colorizer, EventFamily } from '@core/logger/colorizer_interface.js'

const RESET = '\x1b[0m'
const DIM = '\x1b[2m'
const DEBUG = '\x1b[38;5;244m'
const INFO = '\x1b[38;5;80m'
const WARN = '\x1b[38;5;221m'
const ERROR = '\x1b[38;5;203m'
const MODULE = '\x1b[38;5;147m'

const CALL_TYPE_COLORS: Record<string, string> = {
  runtime: '\x1b[38;5;252m',
  agent: '\x1b[38;5;114m',
  workflow: '\x1b[38;5;110m',
  model: '\x1b[38;5;183m',
  tool: '\x1b[38;5;117m',
  state: '\x1b[38;5;222m',
  context: '\x1b[38;5;248m',
}

const ACTION_COLORS: Record<string, string> = {
  start: '\x1b[38;5;114m',
  stop: '\x1b[38;5;114m',
  complete: '\x1b[38;5;114m',
  done: '\x1b[38;5;114m',
  error: '\x1b[38;5;203m',
  step: '\x1b[38;5;110m',
  request: '\x1b[38;5;110m',
  response: '\x1b[38;5;117m',
  switch: '\x1b[38;5;222m',
  change: '\x1b[38;5;222m',
  snapshot: '\x1b[38;5;248m',
  trim: '\x1b[38;5;248m',
  status: '\x1b[38;5;248m',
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
