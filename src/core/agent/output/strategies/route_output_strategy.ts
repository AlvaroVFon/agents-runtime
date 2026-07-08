import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class RouteOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!hasString(parsed.classification)) missing.push('classification (string)')
    if (!hasString(parsed.targetAgent)) missing.push('targetAgent (string)')
    if (!hasString(parsed.output)) missing.push('output (string)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain why you chose this route",',
      '  "classification": "The category this task was classified as",',
      '  "targetAgent": "The agent that was delegated to",',
      '  "output": "The result from the delegated agent"',
      '}',
      '',
    ].join('\n')
  }
}
