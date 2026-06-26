import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { Model } from '@/core/model/model.interface.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { Role, type Message } from '@/core/types/message.js'
import { FinishReason } from '@/core/model/types.js'
import type { ToolResult } from '@/core/tool/types.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Tool } from '@/core/tool/tool.js'
import {
  type RuntimeConfig,
  type RuntimeState,
  type StepResult,
  type RuntimeResult,
  RuntimeStatus,
  StopReason,
} from './runtime.interfaces.js'

export class Runtime {
  private state: RuntimeState = this.initialState()

  constructor(
    private readonly providers: Provider[],
    private readonly agents: Agent[],
    private readonly context: Context,
    private readonly history: History,
    private readonly eventBus: EventBus,
    private readonly tools: Tool[],
    private readonly config: RuntimeConfig,
  ) {}

  start(agentName: string, task: string, modelId?: string): void {
    if (this.state.status !== RuntimeStatus.IDLE) {
      throw new Error('Runtime already started')
    }

    const agent = this.agents.find(a => a.name === agentName)
    if (!agent) {
      throw new Error(`Agent '${agentName}' not found`)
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

    const agent = this.agents.find(a => a.name === this.state.agentName)
    if (!agent) {
      this.state.status = RuntimeStatus.ERROR
      return {
        iteration: this.state.currentIteration,
        response: this.emptyResponse(this.state.modelId ?? this.config.defaultModelId),
        toolResults: [],
        shouldContinue: false,
        stopReason: StopReason.NO_AGENT,
      }
    }

    const modelId = this.state.modelId ?? this.config.defaultModelId
    let model: Model | null = null
    for (const provider of this.providers) {
      try {
        model = await provider.getModel(modelId, { tools: this.tools })
        break
      } catch {
        continue
      }
    }
    if (!model) {
      this.state.status = RuntimeStatus.ERROR
      return {
        iteration: this.state.currentIteration,
        response: this.emptyResponse(modelId),
        toolResults: [],
        shouldContinue: false,
        stopReason: StopReason.NO_PROVIDER,
      }
    }

    const window = this.context.getWindow(model.capabilities.contextWindow)
    const response = await agent.execute(window.messages, model)

    const assistantMsg = {
      role: Role.ASSISTANT,
      content: response.content,
      ...(response.toolCalls ? { toolCalls: response.toolCalls } : {}),
    }
    this.history.add(assistantMsg as Message, response.usage.totalTokens)

    this.state.accumulatedUsage.promptTokens += response.usage.promptTokens
    this.state.accumulatedUsage.completionTokens += response.usage.completionTokens
    this.state.accumulatedUsage.totalTokens += response.usage.totalTokens

    let shouldContinue = false
    let stopReason: StopReason | null = null
    const toolResults: ToolResult[] = []

    if (response.toolCalls && response.toolCalls.length > 0) {
      shouldContinue = true
    } else {
      switch (response.finishReason) {
        case FinishReason.STOP:
        case FinishReason.LENGTH:
          stopReason = StopReason.COMPLETED
          break
        case FinishReason.ERROR:
          stopReason = StopReason.ERROR
          break
      }
    }

    return {
      iteration: this.state.currentIteration,
      response,
      toolResults,
      shouldContinue,
      stopReason,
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
    this.state = this.initialState()
  }

  private initialState(): RuntimeState {
    return {
      status: RuntimeStatus.IDLE,
      agentName: null,
      task: null,
      modelId: null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      startTime: null,
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }
  }

  private emptyResponse(modelId: string) {
    return {
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId,
    }
  }
}
