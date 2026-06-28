import type { ModelCapabilities } from '@/core/model/types.js'

const KNOWN: Record<string, Partial<ModelCapabilities>> = {
  'gpt-4': { contextWindow: 8192, maxTokens: 8192 },
  'gpt-4-32k': { contextWindow: 32768, maxTokens: 8192 },
  'gpt-4-turbo': { contextWindow: 128000, maxTokens: 4096 },
  'gpt-4o': { contextWindow: 128000, maxTokens: 16384 },
  'gpt-4o-mini': { contextWindow: 128000, maxTokens: 16384 },
  o1: { contextWindow: 200000, maxTokens: 100000 },
  'o3-mini': { contextWindow: 200000, maxTokens: 100000 },
}

export const DEFAULT_CAPABILITIES: ModelCapabilities = {
  toolCalling: true,
  streaming: true,
  maxTokens: 16384,
  contextWindow: 128000,
}

export function getCapabilitiesFallback(modelId: string): ModelCapabilities {
  const caps = KNOWN[modelId] ?? {}
  return {
    toolCalling: caps.toolCalling ?? DEFAULT_CAPABILITIES.toolCalling,
    streaming: caps.streaming ?? DEFAULT_CAPABILITIES.streaming,
    maxTokens: caps.maxTokens ?? DEFAULT_CAPABILITIES.maxTokens,
    contextWindow: caps.contextWindow ?? DEFAULT_CAPABILITIES.contextWindow,
  }
}
