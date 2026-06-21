import type { Tool } from '@/core/tool/tool.ts'
import type { ToolCall } from '@/core/tool/types.ts'

export type FinishReason = 'stop' | 'length' | 'tool_calls' | 'error'

export interface ModelOptions {
  temperature?: number
  topP?: number
  maxTokens?: number
  stop?: string[]
  seed?: number
  frequencyPenalty?: number
  presencePenalty?: number
  signal?: AbortSignal
  tools?: Tool[]
}

export interface ModelResponse {
  content: string
  toolCalls?: ToolCall[]
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
  finishReason: FinishReason
  modelId: string
}

export interface StreamChunk {
  content: string
  toolCalls?: ToolCall[]
  done: boolean
  finishReason?: FinishReason
  usage?: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export interface ModelCapabilities {
  toolCalling: boolean
  streaming: boolean
  maxTokens: number
  contextWindow: number
}

export interface ModelInfo {
  modelId: string
  providerId: string
  capabilities: ModelCapabilities
  metadata?: Record<string, unknown>
}
