import type { Agent } from '@/core/agent/agent.interface.js'
import { parseOutput } from '@/core/agent/output_parser.js'
import type { Context } from '@/core/context/context.js'
import type { EventBus, EventContext } from '@/core/events/event_bus.interface.js'
import { EventType } from '@/core/events/types.js'
import type { History } from '@/core/history/history.interface.js'
import type { Model } from '@/core/model/model.interface.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { Role, type Message } from '@/core/types/message.types.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { ToolCall, ToolResult } from '@/core/tool/types.js'
import {
  type RuntimeConfig,
  type RuntimeState,
  type StepResult,
  type RuntimeResult,
  RuntimeStatus,
  StopReason,
} from './runtime.interfaces.js'
import { RuntimeStateMachine } from './state_machine.js'
import { ExecutionContext } from './execution_context.js'

export class Runtime {
  private readonly stateMachine = new RuntimeStateMachine()
  private parsedOutput: string | null = null

  constructor(
    private readonly providers: Provider[],
    private readonly agents: Agent[],
    private readonly context: Context,
    private readonly history: History,
    private readonly eventBus: EventBus,
    private readonly config: RuntimeConfig,
    private readonly executionContext: ExecutionContext,
  ) {}

  start(agentName: string, task: string, modelId?: string): void {
    const agent = this.agents.find((a) => a.name === agentName)
    if (!agent) {
      throw new Error(`Agent '${agentName}' not found`)
    }

    this.executionContext.reset(this.config)
    this.stateMachine.start(agentName, task, modelId)
    this.eventBus.emit(EventType.RUNTIME_START, { agentName }, this.eventContext)

    this.history.add({ role: Role.USER, content: task })
  }

  async step(): Promise<StepResult> {
    this.assertRunning()
    if (this.executionContext.isCancelled) {
      throw new Error('Runtime was cancelled')
    }
    this.stateMachine.incrementIteration()

    const agent = this.resolveAgent()
    const model = await this.resolveModel(agent)

    this.eventBus.emit(
      EventType.AGENT_STEP,
      {
        step: this.stateMachine.getState().currentIteration,
        action: 'execute',
        agentName: agent.name,
      },
      this.eventContext,
    )
    const response = await this.executeAgent(agent, model)
    this.recordAssistantResponse(response)

    const { toolResults, shouldContinue, stopReason } = await this.handleStepResult(response, agent)

    return {
      iteration: this.stateMachine.getState().currentIteration,
      response,
      toolResults,
      shouldContinue,
      stopReason,
    }
  }

  finish(stopReason: StopReason = StopReason.COMPLETED, output = ''): RuntimeResult {
    if (this.stateMachine.getState().status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }

    this.eventBus.emit(EventType.RUNTIME_STOP, {}, this.eventContext)
    const finalState = this.stateMachine.getState()
    const durationMs = finalState.startTime !== null ? Date.now() - finalState.startTime : 0

    const finalOutput = this.parsedOutput ?? output
    const result: RuntimeResult = {
      output: finalOutput,
      stopReason,
      iterations: finalState.currentIteration,
      toolCallsExecuted: finalState.toolCallsExecuted,
      usage: { ...finalState.accumulatedUsage },
      durationMs,
    }

    this.stateMachine.setIdle()

    return result
  }

  stop(): RuntimeResult {
    const currentStatus = this.stateMachine.getState().status
    if (currentStatus !== RuntimeStatus.RUNNING && currentStatus !== RuntimeStatus.ERROR) {
      throw new Error('Runtime is not running')
    }

    this.executionContext.cancel()
    this.eventBus.emit(EventType.RUNTIME_STOP, {}, this.eventContext)

    const finalState = this.stateMachine.getState()
    const durationMs = finalState.startTime !== null ? Date.now() - finalState.startTime : 0

    this.stateMachine.setIdle()

    return {
      output: '',
      stopReason: StopReason.CANCELLED,
      iterations: finalState.currentIteration,
      toolCallsExecuted: finalState.toolCallsExecuted,
      usage: { ...finalState.accumulatedUsage },
      durationMs,
    }
  }

  getState(): RuntimeState {
    return this.stateMachine.getState()
  }

  reset(): void {
    this.stateMachine.reset()
  }

  private assertRunning(): void {
    if (this.stateMachine.getState().status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }
  }

  private resolveAgent(): Agent {
    const agentName = this.stateMachine.getState().agentName
    const agent = this.agents.find((a) => a.name === agentName)
    if (!agent) {
      this.stateMachine.setError()
      throw new Error(`Agent '${agentName}' not found`)
    }
    return agent
  }

  private async resolveModel(agent: Agent): Promise<Model> {
    const modelId = this.stateMachine.getState().modelId ?? this.config.defaultModelId
    for (const provider of this.providers) {
      try {
        return await provider.getModel(modelId, { tools: agent.tools })
      } catch {
        continue
      }
    }
    this.stateMachine.setError()
    throw new Error(`No provider found for model '${modelId}'`)
  }

  private async executeAgent(agent: Agent, model: Model): Promise<ModelResponse> {
    const window = this.context.getWindow(model.capabilities.contextWindow)
    const signal = this.executionContext.abortSignal

    this.eventBus.emit(EventType.MODEL_REQUEST, { modelId: model.modelId }, this.eventContext)
    const modelStart = Date.now()
    const response = await agent.execute(window.messages, model, signal)
    this.eventBus.emit(
      EventType.MODEL_RESPONSE,
      {
        modelId: model.modelId,
        durationMs: Date.now() - modelStart,
      },
      this.eventContext,
    )

    return response
  }

  switchAgent(agentName: string, task: string): void {
    const agent = this.agents.find((a) => a.name === agentName)
    if (!agent) {
      throw new Error(`Agent '${agentName}' not found`)
    }
    this.stateMachine.switchAgent(agentName, task)
    this.history.add({ role: Role.USER, content: task })
  }

  getParsedOutput(): string | null {
    return this.parsedOutput
  }

  cancel(): void {
    this.executionContext.cancel()
  }

  private recordAssistantResponse(response: ModelResponse): void {
    const assistantMsg = {
      role: Role.ASSISTANT,
      content: response.content,
      ...(response.toolCalls ? { toolCalls: response.toolCalls } : {}),
    }
    this.history.add(assistantMsg as Message, response.usage.totalTokens)

    this.stateMachine.accumulateUsage(
      response.usage.promptTokens,
      response.usage.completionTokens,
      response.usage.totalTokens,
    )
  }

  private async handleStepResult(
    response: ModelResponse,
    agent: Agent,
  ): Promise<{
    toolResults: ToolResult[]
    shouldContinue: boolean
    stopReason: StopReason | null
  }> {
    if (this.shouldStopAtMaxIterations()) {
      return {
        toolResults: [] as ToolResult[],
        shouldContinue: false,
        stopReason: StopReason.MAX_ITERATIONS,
      }
    }

    if (response.toolCalls?.length) {
      const toolResults = await this.executeTools(agent, response.toolCalls)
      return { toolResults, shouldContinue: true, stopReason: null }
    }

    const parseResult = parseOutput(response.content, agent.outputKind)
    if (parseResult.success) {
      this.parsedOutput = JSON.stringify(parseResult.data)
      return { toolResults: [], shouldContinue: false, stopReason: StopReason.COMPLETED }
    }

    const retries = this.stateMachine.incrementParseRetries()
    const maxRetries = this.config.maxParseRetries ?? 3
    if (retries < maxRetries) {
      this.history.add({ role: Role.USER, content: parseResult.feedback })
      return { toolResults: [], shouldContinue: true, stopReason: null }
    }

    return { toolResults: [] as ToolResult[], shouldContinue: false, stopReason: StopReason.ERROR }
  }

  private shouldStopAtMaxIterations(): boolean {
    return this.stateMachine.getState().currentIteration >= (this.config.maxIterations ?? 25)
  }

  private async executeTools(agent: Agent, toolCalls: ToolCall[]): Promise<ToolResult[]> {
    const signal = this.executionContext.abortSignal
    const results = await Promise.all(
      toolCalls.map(async (tc) => {
        const tool = agent.tools.find((t) => t.name === tc.name)
        if (!tool) {
          return { toolCallId: tc.id, output: `Error: tool "${tc.name}" not found` }
        }

        this.eventBus.emit(
          EventType.TOOL_START,
          { toolName: tc.name, args: tc.arguments },
          this.eventContext,
        )
        const toolStart = Date.now()
        try {
          const result = await tool.execute(tc.arguments, tc.id, signal)
          this.eventBus.emit(
            EventType.TOOL_COMPLETE,
            {
              toolName: tc.name,
              durationMs: Date.now() - toolStart,
            },
            this.eventContext,
          )
          return result
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          this.eventBus.emit(
            EventType.TOOL_ERROR,
            {
              toolName: tc.name,
              error: err instanceof Error ? err : new Error(msg),
            },
            this.eventContext,
          )
          return { toolCallId: tc.id, output: `Error: ${msg}` }
        }
      }),
    )

    this.stateMachine.addToolCalls(results.length)

    for (const tr of results) {
      this.history.add({
        role: Role.TOOL,
        toolCallId: tr.toolCallId,
        content: tr.output,
      } as Message)
    }

    return results
  }

  private get eventContext(): EventContext {
    return {
      traceId: this.executionContext.traceId,
      sessionId: this.executionContext.sessionId,
    }
  }
}
