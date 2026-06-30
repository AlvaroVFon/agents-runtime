export interface ModelPricing {
  promptPerMTok: number
  completionPerMTok: number
}

export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

const TABLE: Record<string, ModelPricing> = {
  'gpt-4o': { promptPerMTok: 2.5, completionPerMTok: 10.0 },
  'gpt-4o-mini': { promptPerMTok: 0.15, completionPerMTok: 0.6 },
  'gpt-4.1': { promptPerMTok: 2.0, completionPerMTok: 8.0 },
  'gpt-4.1-mini': { promptPerMTok: 0.4, completionPerMTok: 1.6 },
  'gpt-4.1-nano': { promptPerMTok: 0.1, completionPerMTok: 0.4 },
  o1: { promptPerMTok: 15.0, completionPerMTok: 60.0 },
  'o1-mini': { promptPerMTok: 3.0, completionPerMTok: 12.0 },
  'o3-mini': { promptPerMTok: 1.1, completionPerMTok: 4.4 },
  'claude-sonnet-4-5': { promptPerMTok: 3.0, completionPerMTok: 15.0 },
  'claude-haiku-4-5': { promptPerMTok: 1.0, completionPerMTok: 5.0 },
}

export interface CostBreakdown {
  promptUsd: number
  completionUsd: number
  totalUsd: number
  priced: boolean
}

export function isPriced(modelId: string): boolean {
  return Object.prototype.hasOwnProperty.call(TABLE, modelId)
}

export function priceFor(modelId: string, usage: TokenUsage): CostBreakdown {
  const pricing = TABLE[modelId]
  if (!pricing) {
    return { promptUsd: 0, completionUsd: 0, totalUsd: 0, priced: false }
  }
  const promptUsd = (usage.promptTokens / 1_000_000) * pricing.promptPerMTok
  const completionUsd = (usage.completionTokens / 1_000_000) * pricing.completionPerMTok
  return {
    promptUsd,
    completionUsd,
    totalUsd: promptUsd + completionUsd,
    priced: true,
  }
}
