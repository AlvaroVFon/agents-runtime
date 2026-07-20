import { knownCapabilities } from '@core/model/known_capabilities.js'
import type { ModelCapabilities } from '@core/model/types.js'

/**
 * OpenAI-specific fallback capabilities.
 *
 * Delegates to the shared known-capabilities registry for context window
 * and max tokens. OpenAI models always support tool calling and streaming.
 */
export function getCapabilitiesFallback(modelId: string): ModelCapabilities {
  const base = knownCapabilities(modelId)
  return {
    toolCalling: true,
    streaming: true,
    contextWindow: base.contextWindow,
    maxTokens: base.maxTokens,
  }
}
