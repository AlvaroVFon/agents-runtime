import type { AgentOutput, ParseResult } from '@core/agent/output/types.js'
import type { OutputKind } from '@core/agent/agent_types.js'
import type { OutputStrategiesRegistry } from '@core/agent/output/registry.js'

export class OutputParser {
  constructor(private readonly strategies: OutputStrategiesRegistry) {}

  private readonly MSG_NOT_OBJECT =
    'Expected a JSON object, but got something else. Please respond with a JSON object.'

  parse(raw: string, kind: OutputKind): ParseResult<AgentOutput> {
    const extracted = this.extractJson(raw)
    if (extracted === null) {
      return { success: false, feedback: this.msgNotJson(raw) }
    }

    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(extracted)
    } catch {
      return { success: false, feedback: this.msgParseError(extracted) }
    }

    if (!this.isJsonObject(parsed)) {
      return { success: false, feedback: this.MSG_NOT_OBJECT }
    }

    const fieldsResult = this.validateFields(parsed, kind)
    if (!fieldsResult.success) {
      return fieldsResult
    }

    return { success: true, data: parsed as unknown as AgentOutput }
  }

  private msgNotJson(raw: string): string {
    return `Your output could not be parsed as JSON. Expected valid JSON. Output received:\n\n${raw}\n\nPlease respond with ONLY valid JSON in the format specified.`
  }

  private msgParseError(extracted: string): string {
    const snippet = extracted.length > 200 ? extracted.slice(0, 200) + '...' : extracted
    return `Your output is not valid JSON. Parse error: ${snippet}\n\nPlease respond with ONLY valid JSON.`
  }

  private msgInvalidFields(fields: string): string {
    return `The JSON output is missing or has invalid fields: ${fields}. Please review the required format and respond with valid JSON.`
  }

  private isJsonObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private extractJson(raw: string): string | null {
    const jsonBlockMatch = raw.match(/```(?:json)?\s*\n?([\s\S]*?)```/)
    if (jsonBlockMatch) {
      const trimmed = jsonBlockMatch[1]!.trim()
      if (trimmed.length > 0) return trimmed
    }

    const trimmed = raw.trim()
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      return trimmed
    }

    return null
  }

  private validateFields(
    parsed: Record<string, unknown>,
    kind: OutputKind,
  ): ParseResult<AgentOutput> {
    const missing = new Set<string>()

    if (!this.hasString(parsed.reasoning)) {
      missing.add('reasoning (string)')
    }

    const strategy = this.strategies.get(kind)
    const strategyMissing = strategy ? strategy.validate(parsed) : []
    for (const field of strategyMissing) {
      missing.add(field)
    }

    if (missing.size > 0) {
      const fields = [...missing].join(', ')
      return { success: false, feedback: this.msgInvalidFields(fields) }
    }

    return { success: true, data: parsed as unknown as AgentOutput }
  }

  private hasString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0
  }
}
