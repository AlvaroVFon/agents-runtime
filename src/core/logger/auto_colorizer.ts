import type { Colorizer } from '@core/logger/colorizer_interface.js'
import { AnsiColorizer } from '@adapters/logger/adapters/ansi_colorizer.js'

export interface AutoColorizerOptions {
  force?: boolean
}

export class AutoColorizer {
  private constructor() {}

  static resolve(opts: AutoColorizerOptions = {}): Colorizer {
    if (opts.force === true) return new AnsiColorizer(true)
    if (opts.force === false) return new AnsiColorizer(false)
    if (process.env.NO_COLOR !== undefined) return new AnsiColorizer(false)
    if (process.env.FORCE_COLOR !== undefined) return new AnsiColorizer(true)
    if (process.env.CI === 'true') return new AnsiColorizer(false)
    if (process.env.NODE_ENV === 'test') return new AnsiColorizer(false)
    if (process.stdout.isTTY === true) return new AnsiColorizer(true)
    return new AnsiColorizer(false)
  }
}
