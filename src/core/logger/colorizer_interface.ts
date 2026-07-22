import type { LogLevel } from '@core/logger/logger_interface.js'

export type EventFamily = string

export interface Colorizer {
  readonly enabled: boolean
  level(s: string, level: LogLevel): string
  module(s: string): string
  dim(s: string): string
  eventFamily?(s: string, family: EventFamily): string
}
