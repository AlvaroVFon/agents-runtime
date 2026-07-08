import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class RouteOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!hasString(parsed.category)) missing.push('category (string)')
    if (!hasString(parsed.targetAgent)) missing.push('targetAgent (string)')
    if (!hasString(parsed.task)) missing.push('task (string)')
    if (!hasString(parsed.result)) missing.push('result (string)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain your classification decision",',
      '  "category": "The category the task was classified as",',
      '  "targetAgent": "The agent delegated to",',
      '  "task": "The original task that was routed",',
      '  "result": "The result returned by the delegate agent"',
      '}',
      '',
    ].join('\n')
  }
}
