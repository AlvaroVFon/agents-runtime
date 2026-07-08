import type { OutputStrategy } from '@core/agent/output_strategy_interface.js'
import { OutputKind } from '@core/agent/agent_types.js'

const JSON_PREAMBLE =
  'You MUST respond in the following JSON format. ONLY output valid JSON — no other text, no markdown formatting.'

function hasString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

class PlanOutputStrategy implements OutputStrategy {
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

class ReviewOutputStrategy implements OutputStrategy {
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

class GeneralOutputStrategy implements OutputStrategy {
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

class RouteOutputStrategy implements OutputStrategy {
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

class OrchestrateOutputStrategy implements OutputStrategy {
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

export class OutputStrategiesRegistry {
  private strategies = new Map<OutputKind, OutputStrategy>()

  constructor() {
    this.register(OutputKind.PLAN, new PlanOutputStrategy())
    this.register(OutputKind.REVIEW, new ReviewOutputStrategy())
    this.register(OutputKind.GENERAL, new GeneralOutputStrategy())
    this.register(OutputKind.ROUTE, new RouteOutputStrategy())
    this.register(OutputKind.ORCHESTRATE, new OrchestrateOutputStrategy())
  }

  register(kind: OutputKind, strategy: OutputStrategy): this {
    this.strategies.set(kind, strategy)
    return this
  }

  get(kind: OutputKind): OutputStrategy | undefined {
    return this.strategies.get(kind)
  }

  getAll(): OutputStrategy[] {
    return Array.from(this.strategies.values())
  }
}
