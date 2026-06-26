import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import { EventType, type Event } from '@/core/events/types.js'
import type { History } from '@/core/history/history.js'
import type { Model } from '@/core/model/model.interface.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { Role, type Message } from '@/core/types/message.js'
import { FinishReason, type ModelResponse } from '@/core/model/types.js'
import type { ToolCall, ToolResult } from '@/core/tool/types.js'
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

    const agent = this.agents.find((a) => a.name === agentName)
    if (!agent) {
      throw new Error(`Agent '${agentName}' not found`)
    }

    this.emitEvent(EventType.RUNTIME_START, {})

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
    this.assertRunning()
    this.state.currentIteration++

    const agent = this.resolveAgent()
    const model = await this.resolveModel()

    this.emitEvent(EventType.AGENT_STEP, { step: this.state.currentIteration, action: 'execute' })
    const response = await this.executeAgent(agent, model)
    this.recordAssistantResponse(response)

    let toolResults: ToolResult[] = []
    let shouldContinue = false
    let stopReason: StopReason | null = null

    if (response.toolCalls && response.toolCalls.length > 0) {
      toolResults = await this.executeTools(agent, response.toolCalls)
      shouldContinue = true
    } else {
      const outcome = this.determineStopReason(response)
      shouldContinue = outcome.shouldContinue
      stopReason = outcome.stopReason
    }

    if (this.state.currentIteration >= (this.config.maxIterations ?? 25)) {
      shouldContinue = false
      stopReason = StopReason.MAX_ITERATIONS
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

    this.emitEvent(EventType.RUNTIME_STOP, {})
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

  private assertRunning(): void {
    if (this.state.status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }
  }

  private resolveAgent(): Agent {
    const agent = this.agents.find((a) => a.name === this.state.agentName)
    if (!agent) {
      this.state.status = RuntimeStatus.ERROR
      throw new Error(`Agent '${this.state.agentName}' not found`)
    }
    return agent
  }

  private async resolveModel(): Promise<Model> {
    const modelId = this.state.modelId ?? this.config.defaultModelId
    for (const provider of this.providers) {
      try {
        return await provider.getModel(modelId, { tools: this.tools })
      } catch {
        continue
      }
    }
    this.state.status = RuntimeStatus.ERROR
    throw new Error(`No provider found for model '${modelId}'`)
  }

  private async executeAgent(agent: Agent, model: Model): Promise<ModelResponse> {
    const window = this.context.getWindow(model.capabilities.contextWindow)

    this.emitEvent(EventType.MODEL_REQUEST, { modelId: model.modelId })
    const modelStart = Date.now()
    const response = await agent.execute(window.messages, model)
    this.emitEvent(EventType.MODEL_RESPONSE, { modelId: model.modelId, durationMs: Date.now() - modelStart })

    return response
  }

  private recordAssistantResponse(response: ModelResponse): void {
    const assistantMsg = {
      role: Role.ASSISTANT,
      content: response.content,
      ...(response.toolCalls ? { toolCalls: response.toolCalls } : {}),
    }
    this.history.add(assistantMsg as Message, response.usage.totalTokens)

    this.state.accumulatedUsage.promptTokens += response.usage.promptTokens
    this.state.accumulatedUsage.completionTokens += response.usage.completionTokens
    this.state.accumulatedUsage.totalTokens += response.usage.totalTokens
  }

  private determineStopReason(response: ModelResponse): {
    shouldContinue: false
    stopReason: StopReason
  } {
    switch (response.finishReason) {
      case FinishReason.STOP:
        return { shouldContinue: false, stopReason: StopReason.COMPLETED }
      case FinishReason.LENGTH:
        return { shouldContinue: false, stopReason: StopReason.MAX_TOKENS }
      case FinishReason.ERROR:
        return { shouldContinue: false, stopReason: StopReason.ERROR }
      default:
        return { shouldContinue: false, stopReason: StopReason.ERROR }
    }
  }

  private async executeTools(agent: Agent, toolCalls: ToolCall[]): Promise<ToolResult[]> {
    const results = await Promise.all(
      toolCalls.map(async (tc) => {
        const tool = agent.tools.find((t) => t.name === tc.name)
        if (!tool) {
          return { toolCallId: tc.id, output: `Error: tool "${tc.name}" not found` }
        }

        this.emitEvent(EventType.TOOL_START, { toolName: tc.name, args: tc.arguments })
        const toolStart = Date.now()
        try {
          const result = await tool.execute(tc.arguments, tc.id)
          this.emitEvent(EventType.TOOL_COMPLETE, { toolName: tc.name, durationMs: Date.now() - toolStart })
          return result
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          this.emitEvent(EventType.TOOL_ERROR, { toolName: tc.name, error: err instanceof Error ? err : new Error(msg) })
          return { toolCallId: tc.id, output: `Error: ${msg}` }
        }
      }),
    )

    this.state.toolCallsExecuted += results.length

    for (const tr of results) {
      this.history.add({ role: Role.TOOL, toolCallId: tr.toolCallId, content: tr.output } as Message)
    }

    return results
  }

  private emitEvent<P>(type: EventType, payload: P): void {
    this.eventBus.emit({
      type,
      metadata: {
        traceId: `runtime-${this.state.startTime}`,
        spanId: `step-${this.state.currentIteration}`,
        timestamp: new Date().toISOString(),
        sequence: this.state.currentIteration,
      },
      payload,
    } as Event)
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
