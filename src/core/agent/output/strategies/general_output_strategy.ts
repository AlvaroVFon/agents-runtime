import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class GeneralOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!hasString(parsed.summary)) missing.push('summary (string)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain your thought process",',
      '  "summary": "A concise summary of your response",',
      '  "keyFindings": ["Finding 1", "Finding 2 (optional)"]',
      '}',
      '',
    ].join('\n')
  }
}
