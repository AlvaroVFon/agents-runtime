import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { Role } from '@/core/types/message.js'
import type { Agent } from '@/core/agent/agent.js'
import {
  type RuntimeConfig,
  type RuntimeState,
  type StepResult,
  type RuntimeResult,
  RuntimeStatus,
  StopReason,
} from './runtime.interfaces.js'

const INITIAL_STATE: RuntimeState = {
  status: RuntimeStatus.IDLE,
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
    if (this.state.status !== RuntimeStatus.IDLE) {
      throw new Error('Runtime already started')
    }

    this.state = {
      status: RuntimeStatus.RUNNING,
      agentName,
      task,
      modelId: modelId ?? null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      startTime: Date.now(),
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }

    this.history.add({ role: Role.USER, content: task })
  }

  async step(): Promise<StepResult> {
    if (this.state.status !== RuntimeStatus.RUNNING) {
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
    if (this.state.status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }

    const durationMs = this.state.startTime !== null ? Date.now() - this.state.startTime : 0

    const result: RuntimeResult = {
      output: '',
      stopReason: StopReason.COMPLETED,
      iterations: this.state.currentIteration,
      toolCallsExecuted: this.state.toolCallsExecuted,
      usage: { ...this.state.accumulatedUsage },
      durationMs,
    }

    this.state.status = RuntimeStatus.IDLE

    return result
  }

  getState(): RuntimeState {
    return { ...this.state }
  }

  reset(): void {
    this.state = { ...INITIAL_STATE }
  }
}
