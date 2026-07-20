import type { ModelCapabilities } from './types.js'

/**
 * Known model context windows fallback registry.
 *
 * When a provider cannot determine the context window from the model API
 * (Ollama model_info, OpenAI model retrieval, etc.), this registry provides
 * a best-effort fallback based on documented specs.
 *
 * Exact matches take priority over prefix matches.
 *
 * Source references:
 *   OpenAI:  https://platform.openai.com/docs/models
 *   Ollama:  https://ollama.com/library (model card "context length")
 *   Other:   vendor documentation or common knowledge for widely-used models
 */

interface KnownEntry {
  contextWindow: number
  maxTokens?: number
}

const EXACT: Record<string, KnownEntry> = {
  // ── OpenAI GPT-4.1 series (1M context) ──────────────────────────────────
  'gpt-4.1': { contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-mini': { contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-nano': { contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-2025-05-14': { contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-mini-2025-07-18': { contextWindow: 1_047_576, maxTokens: 16_384 },
  'gpt-4.1-nano-2025-07-18': { contextWindow: 1_047_576, maxTokens: 16_384 },

  // ── OpenAI GPT-4o series (128K context) ──────────────────────────────────
  'gpt-4o': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-2024-08-06': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-2024-05-13': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-audio-preview': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-audio-preview-2024-10-01': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-search-preview': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-mini-search-preview': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-mini': { contextWindow: 128_000, maxTokens: 16_384 },
  'gpt-4o-mini-2024-07-18': { contextWindow: 128_000, maxTokens: 16_384 },

  // ── OpenAI GPT-4 Turbo (128K context) ────────────────────────────────────
  'gpt-4-turbo': { contextWindow: 128_000, maxTokens: 4_096 },
  'gpt-4-turbo-2024-04-09': { contextWindow: 128_000, maxTokens: 4_096 },
  'gpt-4-turbo-preview': { contextWindow: 128_000, maxTokens: 4_096 },
  'gpt-4-0125-preview': { contextWindow: 128_000, maxTokens: 4_096 },
  'gpt-4-1106-preview': { contextWindow: 128_000, maxTokens: 4_096 },
  'gpt-4-vision-preview': { contextWindow: 128_000, maxTokens: 4_096 },

  // ── OpenAI GPT-4 base (8K / 32K) ────────────────────────────────────────
  'gpt-4': { contextWindow: 8_192, maxTokens: 8_192 },
  'gpt-4-0613': { contextWindow: 8_192, maxTokens: 8_192 },
  'gpt-4-32k': { contextWindow: 32_768, maxTokens: 8_192 },
  'gpt-4-32k-0613': { contextWindow: 32_768, maxTokens: 8_192 },

  // ── OpenAI o-series reasoning (200K context) ─────────────────────────────
  o1: { contextWindow: 200_000, maxTokens: 100_000 },
  'o1-2024-12-17': { contextWindow: 200_000, maxTokens: 100_000 },
  'o1-mini': { contextWindow: 128_000, maxTokens: 65_536 },
  'o1-mini-2024-09-12': { contextWindow: 128_000, maxTokens: 65_536 },
  'o3-mini': { contextWindow: 200_000, maxTokens: 100_000 },
  'o3-mini-2025-01-31': { contextWindow: 200_000, maxTokens: 100_000 },
  'o4-mini': { contextWindow: 200_000, maxTokens: 100_000 },
  o4: { contextWindow: 200_000, maxTokens: 100_000 },

  // ── Anthropic Claude ─────────────────────────────────────────────────────
  'claude-sonnet-4-5': { contextWindow: 200_000, maxTokens: 8_192 },
  'claude-haiku-4-5': { contextWindow: 200_000, maxTokens: 8_192 },

  // ── Ollama: known model IDs (exact match) ────────────────────────────────
  'nomic-embed-text': { contextWindow: 2_048 },
  llava: { contextWindow: 4_096 },
  'llava:7b': { contextWindow: 4_096 },
  'llava:13b': { contextWindow: 4_096 },
}

/**
 * Prefix-based fallback for models that share a common base name.
 * Checked after exact match, in order. First prefix match wins.
 *
 * Examples:
 *   "llama3.1:8b-instruct-q4_K_M" → matched by prefix "llama3.1" → 128K
 *   "deepseek-r1:14b"             → matched by prefix "deepseek-r1" → 128K
 *   "qwen2.5:32b"                → matched by prefix "qwen2.5" → 128K
 */
const PREFIXES: [prefix: string, entry: KnownEntry][] = [
  // ── Meta Llama ───────────────────────────────────────────────────────────
  ['llama3.3', { contextWindow: 131_072 }],
  ['llama3.2', { contextWindow: 131_072 }],
  ['llama3.1', { contextWindow: 131_072 }],
  ['llama3', { contextWindow: 8_192 }],

  // ── Mistral / Mixtral ────────────────────────────────────────────────────
  ['mistral-nemo', { contextWindow: 131_072 }],
  ['mistral-large', { contextWindow: 131_072 }],
  ['mistral-small', { contextWindow: 32_768 }],
  ['mistral', { contextWindow: 32_768 }],
  ['mixtral', { contextWindow: 32_768 }],
  ['codestral', { contextWindow: 32_768 }],
  ['pixtral', { contextWindow: 128_000 }],
  ['ministral', { contextWindow: 128_000 }],

  // ── Code Llama ───────────────────────────────────────────────────────────
  ['codellama', { contextWindow: 16_384 }],

  // ── Microsoft Phi ────────────────────────────────────────────────────────
  ['phi4', { contextWindow: 131_072 }],
  ['phi3', { contextWindow: 131_072 }],
  ['phi-3', { contextWindow: 131_072 }],
  ['phi-2', { contextWindow: 2_048 }],

  // ── Qwen ─────────────────────────────────────────────────────────────────
  ['qwen2.5', { contextWindow: 131_072 }],
  ['qwen2', { contextWindow: 131_072 }],
  ['qwen', { contextWindow: 32_768 }],

  // ── Google Gemma ─────────────────────────────────────────────────────────
  ['gemma3', { contextWindow: 131_072 }],
  ['gemma2', { contextWindow: 8_192 }],
  ['gemma', { contextWindow: 8_192 }],

  // ── DeepSeek ─────────────────────────────────────────────────────────────
  ['deepseek-r1', { contextWindow: 131_072 }],
  ['deepseek-coder-v2', { contextWindow: 131_072 }],
  ['deepseek-coder', { contextWindow: 16_384 }],
  ['deepseek-v3', { contextWindow: 131_072 }],
  ['deepseek-v2', { contextWindow: 131_072 }],
  ['deepseek', { contextWindow: 4_096 }],

  // ── Cohere ───────────────────────────────────────────────────────────────
  ['command-r-plus', { contextWindow: 131_072 }],
  ['command-r', { contextWindow: 131_072 }],
  ['command-a', { contextWindow: 131_072 }],

  // ── Other ────────────────────────────────────────────────────────────────
  ['dbrx', { contextWindow: 32_768 }],
  ['starcoder2', { contextWindow: 16_384 }],
  ['starcoder', { contextWindow: 8_192 }],
  ['falcon', { contextWindow: 2_048 }],
  ['yi', { contextWindow: 4_096 }],
  ['solar', { contextWindow: 4_096 }],
  ['vicuna', { contextWindow: 2_048 }],
  ['orca-mini', { contextWindow: 2_048 }],
  ['tinyllama', { contextWindow: 2_048 }],
]

/**
 * Sensible global default when no known model matches.
 *
 * 128K is the most common modern context window across providers.
 * This is conservative enough to avoid OOM on most models while
 * being generous enough for practical agent sessions.
 */
export const DEFAULT_CONTEXT_WINDOW = 128_000
export const DEFAULT_MAX_TOKENS = 16_384

/**
 * Look up known capabilities for a model ID.
 *
 * Strategy:
 *   1. Exact match in the known models table
 *   2. Prefix match (first matching prefix wins)
 *   3. Global default (128K / 16K)
 */
export function knownCapabilities(modelId: string): ModelCapabilities {
  // 1. Exact match
  const exact = EXACT[modelId]
  if (exact) {
    return {
      toolCalling: true,
      streaming: true,
      contextWindow: exact.contextWindow,
      maxTokens: exact.maxTokens ?? DEFAULT_MAX_TOKENS,
    }
  }

  // 2. Prefix match (longest prefix first — PREFIXES is ordered)
  for (const [prefix, entry] of PREFIXES) {
    if (modelId.startsWith(prefix)) {
      return {
        toolCalling: true,
        streaming: true,
        contextWindow: entry.contextWindow,
        maxTokens: entry.maxTokens ?? DEFAULT_MAX_TOKENS,
      }
    }
  }

  // 3. Global default
  return {
    toolCalling: true,
    streaming: true,
    contextWindow: DEFAULT_CONTEXT_WINDOW,
    maxTokens: DEFAULT_MAX_TOKENS,
  }
}
