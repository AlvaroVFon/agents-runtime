import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { ToolResult } from '@/core/tool/types.js'
import type { Message } from '@/core/types/message.js'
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

const INITIAL_STATE: RuntimeState = {
  status: 'idle',
  agentName: null,
  task: null,
  modelId: null,
  currentIteration: 0,
  toolCallsExecuted: 0,
  startTime: null,
  accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
}

export class Runtime {
  private state: RuntimeState = { ...INITIAL_STATE }

  constructor(
    private readonly providers: Provider[],
    private readonly agents: Agent[],
    private readonly context: Context,
    private readonly history: History,
    private readonly eventBus: EventBus,
    private readonly config: RuntimeConfig,
  ) {}

  start(agentName: string, task: string, modelId?: string): void {
    if (this.state.status !== 'idle') {
      throw new Error('Runtime already started')
    }

    this.state = {
      status: 'running',
      agentName,
      task,
      modelId: modelId ?? null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      startTime: Date.now(),
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }

    this.history.add({ role: 'user', content: task } satisfies Message)
  }

  async step(): Promise<StepResult> {
    if (this.state.status !== 'running') {
      throw new Error('Runtime is not running')
    }

    this.state.currentIteration++

    return {
      iteration: this.state.currentIteration,
      response: {
        content: '',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        finishReason: 'stop' as const,
        modelId: this.state.modelId ?? this.config.defaultModelId,
      },
      toolResults: [],
      shouldContinue: false,
      stopReason: null,
    }
  }

  finish(): RuntimeResult {
    if (this.state.status !== 'running') {
      throw new Error('Runtime is not running')
    }

    const durationMs = this.state.startTime !== null ? Date.now() - this.state.startTime : 0

    const result: RuntimeResult = {
      output: '',
      stopReason: 'completed',
      iterations: this.state.currentIteration,
      toolCallsExecuted: this.state.toolCallsExecuted,
      usage: { ...this.state.accumulatedUsage },
      durationMs,
    }

    this.state.status = 'idle'

    return result
  }

  getState(): RuntimeState {
    return { ...this.state }
  }

  reset(): void {
    this.state = { ...INITIAL_STATE }
  }
}
