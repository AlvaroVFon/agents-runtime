import type { ToolCall } from '@/core/tool/types.js'

export enum FinishReason {
  STOP = 'stop',
  LENGTH = 'length',
  TOOL_CALLS = 'tool_calls',
  ERROR = 'error',
}

export interface ModelOptions {
  temperature?: number
  topP?: number
  maxTokens?: number
  stop?: string[]
  seed?: number
  frequencyPenalty?: number
  presencePenalty?: number
  signal?: AbortSignal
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
