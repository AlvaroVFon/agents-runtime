import type { ModelCapabilities } from './types.js'

/**
 * Known model context windows — single source of truth for OpenCode Go models.
 *
 * When a provider cannot determine the context window via API introspection,
 * this registry provides the documented value. Exact match only.
 *
 * Sources:
 *   DeepSeek:  https://api-docs.deepseek.com/quick_start/pricing
 *   Qwen:      https://www.alibabacloud.com/help/en/model-studio/text-generation-model
 *   Kimi:      https://platform.kimi.ai/docs/pricing
 *   MiniMax:   https://platform.minimax.io/docs/guides/pricing-paygo
 *   GLM:       https://docs.bigmodel.cn/cn/coding-plan/latest-model
 *   MiMo:      https://mimo.mi.com/docs/en-US/integration/opencode
 */

const KNOWN: Record<string, ModelCapabilities> = {
  // ── DeepSeek (OpenCode Go) ────────────────────────────────────────────────
  'deepseek-v4-flash': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 384_000,
  },
  'deepseek-v4-pro': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 384_000,
  },

  // ── Qwen (Alibaba Cloud) ──────────────────────────────────────────────────
  'qwen3.7-max': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 131_072,
  },
  'qwen3.7-plus': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 131_072,
  },

  // ── Kimi (Moonshot AI) ────────────────────────────────────────────────────
  'kimi-k3': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 131_072,
  },
  'kimi-k2.7-code': {
    toolCalling: true,
    streaming: true,
    contextWindow: 262_144,
    maxTokens: 32_768,
  },

  // ── MiniMax ───────────────────────────────────────────────────────────────
  'MiniMax-M3': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 131_072,
  },

  // ── GLM (Zhipu AI) ────────────────────────────────────────────────────────
  'glm-5.2': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_000_000,
    maxTokens: 131_072,
  },

  // ── MiMo (Xiaomi) ─────────────────────────────────────────────────────────
  'mimo-v2.5-pro': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_048_576,
    maxTokens: 131_072,
  },
  'mimo-v2.5': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_048_576,
    maxTokens: 131_072,
  },
}

/** Sensible global default: 1M context, 128K max tokens. */
const DEFAULT: ModelCapabilities = {
  toolCalling: true,
  streaming: true,
  contextWindow: 1_000_000,
  maxTokens: 128_000,
}

/**
 * Look up known capabilities for a model ID.
 *
 * Strategy:
 *   1. Exact match in KNOWN table
 *   2. Global default (1M / 128K)
 */
export function knownCapabilities(modelId: string): ModelCapabilities {
  return KNOWN[modelId] ?? DEFAULT
}
