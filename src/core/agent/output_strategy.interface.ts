export interface OutputStrategy {
  validate(parsed: Record<string, unknown>): string[]
  formatInstructions(): string
}
