import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { JSON_PREAMBLE, hasString } from '@core/agent/output/strategies/output_strategy_helpers.js'

export class OrchestrationOutputStrategy implements OutputStrategy {
  validate(parsed: Record<string, unknown>): string[] {
    const missing: string[] = []
    if (!hasString(parsed.objective)) missing.push('objective (string)')
    if (!Array.isArray(parsed.subtaskResults) || parsed.subtaskResults.length === 0) {
      missing.push('subtaskResults (non-empty array)')
    }
    if (!hasString(parsed.finalSummary)) missing.push('finalSummary (string)')
    return missing
  }

  formatInstructions(): string {
    return [
      '',
      JSON_PREAMBLE,
      '{',
      '  "reasoning": "Explain the orchestration plan and decisions",',
      '  "objective": "The original complex task objective",',
      '  "subtaskResults": [',
      '    {',
      '      "agent": "The worker agent that executed the subtask",',
      '      "task": "The subtask that was delegated",',
      '      "result": "What the worker returned"',
      '    }',
      '  ],',
      '  "finalSummary": "Synthesized result combining all subtask outcomes"',
      '}',
      '',
    ].join('\n')
  }
}
