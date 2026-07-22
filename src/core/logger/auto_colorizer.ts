import type { Colorizer } from '@core/logger/colorizer_interface.js'
import { AnsiColorizer } from '@adapters/logger/adapters/ansi_colorizer.js'
import { NoopColorizer } from '@adapters/logger/adapters/noop_colorizer.js'

export interface AutoColorizerOptions {
  force?: boolean
}

export class AutoColorizer {
  private constructor() {}

  static resolve(opts: AutoColorizerOptions = {}): Colorizer {
    if (opts.force === true) return new AnsiColorizer(true)
    if (opts.force === false) return new NoopColorizer()
    if (process.env.NO_COLOR !== undefined) return new NoopColorizer()
    if (process.env.FORCE_COLOR !== undefined) return new AnsiColorizer(true)
    if (process.env.CI === 'true') return new NoopColorizer()
    if (process.env.NODE_ENV === 'test') return new NoopColorizer()
    if (process.stdout.isTTY === true) return new AnsiColorizer(true)
    return new NoopColorizer()
  }
}
