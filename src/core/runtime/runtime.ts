import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { ToolResult } from '@/core/tool/types.js'
import type { Agent } from '@/core/agent/agent.js'

export type StopReason = 'completed' | 'max_iterations' | 'cancelled' | 'error' | 'no_agent' | 'no_provider'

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
  status: 'idle' | 'running' | 'finished' | 'error'
  agentName: string | null
  task: string | null
  modelId: string | null
  currentIteration: number
  toolCallsExecuted: number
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
  stopOnError?: boolean
}

export class Runtime {
  constructor(
    public readonly providers: Provider[],
    public readonly agents: Agent[],
    public readonly context: Context,
    public readonly history: History,
    public readonly eventBus: EventBus,
  ) {}
}
