import type { LogLevel } from '@core/logger/logger_interface.js'
import type { Colorizer, EventFamily } from '@core/logger/colorizer_interface.js'

export class NoopColorizer implements Colorizer {
  readonly enabled: false = false

  level(s: string, _level: LogLevel): string {
    return s
  }

  module(s: string): string {
    return s
  }

  dim(s: string): string {
    return s
  }

  eventFamily(s: string, _family: EventFamily): string {
    return s
  }
}
