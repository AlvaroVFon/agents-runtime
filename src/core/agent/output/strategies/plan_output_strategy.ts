import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class PlanOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!hasString(parsed.objective)) missing.push('objective (string)')
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      missing.push('steps (non-empty array)')
    }
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain your thought process for creating this plan",',
      '  "objective": "High-level description of what this plan achieves",',
      '  "steps": [',
      '    {',
      '      "id": "step-1",',
      '      "description": "What this step does",',
      '      "agent": "builder | explorer | general",',
      '      "expectedOutcome": "What this step should produce",',
      '      "complexity": "low | medium | high"',
      '    }',
      '  ]',
      '}',
      '',
    ].join('\n')
  }
}
