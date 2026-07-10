import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class ReviewOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (typeof parsed.approved !== 'boolean') missing.push('approved (boolean)')
    if (!hasString(parsed.feedback)) missing.push('feedback (string)')
    if (!Array.isArray(parsed.issues)) missing.push('issues (array)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain your evaluation of the work being reviewed",',
      '  "approved": true,',
      '  "feedback": "Summary of your review feedback",',
      '  "issues": [',
      '    {',
      '      "severity": "critical | high | medium | low",',
      '      "description": "Description of the issue",',
      '      "suggestion": "How to fix it (optional)"',
      '    }',
      '  ]',
      '}',
      '',
    ].join('\n')
  }
}
