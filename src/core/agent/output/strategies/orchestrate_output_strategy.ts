import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class OrchestrateOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!Array.isArray(parsed.subtasks) || parsed.subtasks.length === 0) {
      missing.push('subtasks (non-empty array)')
    }
    if (!hasString(parsed.synthesis)) missing.push('synthesis (string)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain your orchestration strategy",',
      '  "subtasks": [',
      '    {',
      '      "agent": "The worker agent that handled this subtask",',
      '      "task": "The subtask description",',
      '      "output": "The result returned by the worker"',
      '    }',
      '  ],',
      '  "synthesis": "Combined/synthesized final output from all subtasks"',
      '}',
      '',
    ].join('\n')
  }
}
