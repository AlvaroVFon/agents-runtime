import type { ModelResponse } from '@core/model/types.js'
import type { ToolResult } from '@core/tool/types.js'

export enum RuntimeStatus {
  IDLE = 'idle',
  RUNNING = 'running',
  PAUSED = 'paused',
  FINISHED = 'finished',
  ERROR = 'error',
}

export enum StopReason {
  COMPLETED = 'completed',
  MAX_ITERATIONS = 'max_iterations',
  MAX_TOKENS = 'max_tokens',
  CANCELLED = 'cancelled',
  ERROR = 'error',
  NO_AGENT = 'no_agent',
  NO_PROVIDER = 'no_provider',
}

export interface StepResult {
  iteration: number
  response: ModelResponse
  toolResults: ToolResult[]
  shouldContinue: boolean
  stopReason: StopReason | null
}

export interface RuntimeResult {
  output: string
  stopReason: StopReason
  iterations: number
  toolCallsExecuted: number
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
  durationMs: number
}

export interface RuntimeState {
  status: RuntimeStatus
  agentName: string | null
  task: string | null
  modelId: string | null
  currentIteration: number
  toolCallsExecuted: number
  parseRetries: number
  startTime: number | null
  accumulatedUsage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export interface RuntimeConfig {
  defaultModelId: string
  maxIterations?: number
  maxParseRetries?: number
  stopOnError?: boolean
}
