import type { ModelCapabilities } from './types.js'

/**
 * Known model context windows — single source of truth.
 *
 * When a provider cannot determine the context window via API introspection,
 * this registry provides the documented value. Exact match only — no prefix
 * matching, no Ollama-specific models.
 *
 * Sources:
 *   OpenAI:  https://platform.openai.com/docs/models
 *   Anthropic: https://docs.anthropic.com/en/docs/about-claude/models
 *   DeepSeek: https://api-docs.deepseek.com/quick_start/pricing
 */

const KNOWN: Record<string, ModelCapabilities> = {
  // ── OpenAI GPT-4.1 series (1M context) ──────────────────────────────────
  'gpt-4.1': { toolCalling: true, streaming: true, contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-mini': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_047_576,
    maxTokens: 16_384,
  },
  'gpt-4.1-nano': {
    toolCalling: true,
    streaming: true,
    contextWindow: 1_047_576,
    maxTokens: 16_384,
  },

  // ── OpenAI GPT-4o series (128K context) ──────────────────────────────────
  'gpt-4o': { toolCalling: true, streaming: true, contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-mini': { toolCalling: true, streaming: true, contextWindow: 128_000, maxTokens: 16_384 },

  // ── OpenAI reasoning models (200K context) ───────────────────────────────
  o1: { toolCalling: true, streaming: true, contextWindow: 200_000, maxTokens: 100_000 },
  'o1-mini': { toolCalling: true, streaming: true, contextWindow: 128_000, maxTokens: 65_536 },
  'o3-mini': { toolCalling: true, streaming: true, contextWindow: 200_000, maxTokens: 100_000 },

  // ── Anthropic Claude ─────────────────────────────────────────────────────
  'claude-sonnet-4-5': {
    toolCalling: true,
    streaming: true,
    contextWindow: 200_000,
    maxTokens: 8_192,
  },
  'claude-haiku-4-5': {
    toolCalling: true,
    streaming: true,
    contextWindow: 200_000,
    maxTokens: 8_192,
  },

  // ── DeepSeek (OpenCode Go) ────────────────────────────────────────────────
  'deepseek-chat': { toolCalling: true, streaming: true, contextWindow: 128_000, maxTokens: 8_192 },
  'deepseek-reasoner': {
    toolCalling: true,
    streaming: true,
    contextWindow: 128_000,
    maxTokens: 8_192,
  },
  'deepseek-v4-flash': {
    toolCalling: true,
    streaming: true,
    contextWindow: 128_000,
    maxTokens: 16_384,
  },
}

/** Sensible global default: 128K context, 16K max tokens. */
const DEFAULT: ModelCapabilities = {
  toolCalling: true,
  streaming: true,
  contextWindow: 128_000,
  maxTokens: 16_384,
}

/**
 * Look up known capabilities for a model ID.
 *
 * Strategy:
 *   1. Exact match in KNOWN table
 *   2. Global default (128K / 16K)
 */
export function knownCapabilities(modelId: string): ModelCapabilities {
  return KNOWN[modelId] ?? DEFAULT
}
