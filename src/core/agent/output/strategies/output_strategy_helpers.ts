export const JSON_PREAMBLE =
  'You MUST respond in the following JSON format. ONLY output valid JSON — no other text, no markdown formatting.'

export function hasString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}
