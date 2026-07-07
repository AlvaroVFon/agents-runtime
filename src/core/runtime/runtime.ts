import type { Agent } from '@core/agent/agent_interface.js'
import type { AgentResult } from '@core/agent/agent_output_types.js'
import type { Context } from '@core/context/context.js'
import type { EventBus, EventContext } from '@core/events/event_bus_interface.js'
import { EventType } from '@core/events/types.js'
import type { History } from '@core/history/history_interface.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import type { Provider } from '@core/provider/provider_interface.js'
import { Role, type Message } from '@core/types/message_types.js'
import type { Tool } from '@core/tool/tool_interface.js'
import type { ToolCall, ToolResult } from '@core/tool/types.js'
import {
  RuntimeStatus,
  type RuntimeConfig,
  type StepResult,
  type RuntimeResult,
  StopReason,
} from './runtime_interfaces.js'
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

    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.start(agentName, task, modelId)
    this.emitStatusTransition(prevStatus)

    this.eventBus.emit(EventType.RUNTIME_START, { agentName }, this.eventContext)
    this.eventBus.emit(
      EventType.AGENT_START,
      { sessionId: this.executionContext.sessionId, agentName, task },
      this.eventContext,
    )
    this.eventBus.emit(
      EventType.STATE_SNAPSHOT,
      { snapshot: this.stateMachine.getState() },
      this.eventContext,
    )

    this.context.segmentStart = this.history.length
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
    const agentResult = await this.executeAgent(agent, model)
    this.recordAssistantResponse(agentResult.response)

    const { toolResults, shouldContinue, stopReason } = await this.handleStepResult(
      agentResult,
      agent,
    )

    return {
      iteration: this.stateMachine.getState().currentIteration,
      response: agentResult.response,
      toolResults,
      shouldContinue,
      stopReason,
    }
  }

  finish(stopReason: StopReason = StopReason.COMPLETED, output = ''): RuntimeResult {
    if (this.stateMachine.getState().status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }

    const finalState = this.stateMachine.getState()
    this.eventBus.emit(
      EventType.AGENT_COMPLETE,
      {
        sessionId: this.executionContext.sessionId,
        agentName: finalState.agentName ?? '',
        totalSteps: finalState.currentIteration,
        stopReason,
      },
      this.eventContext,
    )
    this.eventBus.emit(EventType.STATE_SNAPSHOT, { snapshot: finalState }, this.eventContext)

    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.setIdle()
    this.emitStatusTransition(prevStatus)

    this.eventBus.emit(EventType.RUNTIME_STOP, {}, this.eventContext)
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

    return result
  }

  stop(): RuntimeResult {
    const currentStatus = this.stateMachine.getState().status
    if (currentStatus !== RuntimeStatus.RUNNING && currentStatus !== RuntimeStatus.ERROR) {
      throw new Error('Runtime is not running')
    }

    this.executionContext.cancel()
    const finalState = this.stateMachine.getState()
    this.eventBus.emit(
      EventType.AGENT_COMPLETE,
      {
        sessionId: this.executionContext.sessionId,
        agentName: finalState.agentName ?? '',
        totalSteps: finalState.currentIteration,
        stopReason: StopReason.CANCELLED,
      },
      this.eventContext,
    )
    this.eventBus.emit(EventType.STATE_SNAPSHOT, { snapshot: finalState }, this.eventContext)

    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.setIdle()
    this.emitStatusTransition(prevStatus)

    this.eventBus.emit(EventType.RUNTIME_STOP, {}, this.eventContext)

    const durationMs = finalState.startTime !== null ? Date.now() - finalState.startTime : 0

    return {
      output: '',
      stopReason: StopReason.CANCELLED,
      iterations: finalState.currentIteration,
      toolCallsExecuted: finalState.toolCallsExecuted,
      usage: { ...finalState.accumulatedUsage },
      durationMs,
    }
  }

  switchAgent(agentName: string, task: string): void {
    const agent = this.agents.find((a) => a.name === agentName)
    if (!agent) {
      this.transitionToErrorAndThrow(`Agent '${agentName}' not found`)
      return
    }
    const previousAgent = this.stateMachine.getState().agentName ?? ''
    this.stateMachine.switchAgent(agentName, task)
    this.eventBus.emit(
      EventType.AGENT_SWITCH,
      {
        sessionId: this.executionContext.sessionId,
        from: previousAgent,
        to: agentName,
        task,
      },
      this.eventContext,
    )
    this.eventBus.emit(
      EventType.STATE_SNAPSHOT,
      { snapshot: this.stateMachine.getState() },
      this.eventContext,
    )
    this.context.segmentStart = this.history.length
    this.history.add({ role: Role.USER, content: task })
  }

  pause(): void {
    if (this.stateMachine.getState().status !== RuntimeStatus.RUNNING) {
      throw new Error('Runtime is not running')
    }
    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.setPaused()
    this.emitStatusTransition(prevStatus)
    this.eventBus.emit(EventType.RUNTIME_PAUSE, {}, this.eventContext)
  }

  resume(): void {
    if (this.stateMachine.getState().status !== RuntimeStatus.PAUSED) {
      throw new Error('Runtime is not paused')
    }
    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.setRunning()
    this.emitStatusTransition(prevStatus)
    this.eventBus.emit(EventType.RUNTIME_RESUME, {}, this.eventContext)
  }

  getParsedOutput(): string | null {
    return this.parsedOutput
  }

  getSessionId(): string {
    return this.executionContext.sessionId
  }

  private get eventContext(): EventContext {
    return {
      traceId: this.executionContext.traceId,
      sessionId: this.executionContext.sessionId,
    }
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
      this.transitionToErrorAndThrow(`Agent '${agentName}' not found`)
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
    this.transitionToErrorAndThrow(`No provider found for model '${modelId}'`)
  }

  private transitionToErrorAndThrow(message: string): never {
    const prevStatus = this.stateMachine.getState().status
    this.stateMachine.setError()
    this.emitStatusTransition(prevStatus)
    this.eventBus.emit(EventType.RUNTIME_ERROR, { error: new Error(message) }, this.eventContext)
    throw new Error(message)
  }

  private emitStatusTransition(prevStatus: RuntimeStatus): void {
    const newStatus = this.stateMachine.getState().status
    if (prevStatus === newStatus) return
    this.eventBus.emit(
      EventType.STATE_CHANGE,
      { key: 'status', previous: prevStatus, next: newStatus },
      this.eventContext,
    )
    this.eventBus.emit(EventType.RUNTIME_STATUS, { status: newStatus }, this.eventContext)
  }

  private async executeAgent(agent: Agent, model: Model): Promise<AgentResult> {
    const window = this.context.getWindow(model.capabilities.contextWindow)
    const signal = this.executionContext.abortSignal

    this.eventBus.emit(EventType.MODEL_REQUEST, { modelId: model.modelId }, this.eventContext)
    const modelStart = Date.now()
    let result: AgentResult
    try {
      result = await agent.execute(window.messages, model, signal)
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      this.eventBus.emit(
        EventType.AGENT_ERROR,
        { sessionId: this.executionContext.sessionId, error },
        this.eventContext,
      )
      throw error
    }
    this.eventBus.emit(
      EventType.MODEL_RESPONSE,
      {
        modelId: model.modelId,
        durationMs: Date.now() - modelStart,
        usage: result.response.usage,
      },
      this.eventContext,
    )

    return result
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
    agentResult: AgentResult,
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

    if (agentResult.kind === 'tool_calls') {
      const toolResults = await this.executeTools(agent, agentResult.toolCalls)
      return { toolResults, shouldContinue: true, stopReason: null }
    }

    if (agentResult.kind === 'output') {
      this.parsedOutput = JSON.stringify(agentResult.output)
      return { toolResults: [], shouldContinue: false, stopReason: StopReason.COMPLETED }
    }

    const retries = this.stateMachine.incrementParseRetries()
    const maxRetries = this.config.maxParseRetries ?? 3
    if (retries < maxRetries) {
      this.history.add({ role: Role.USER, content: agentResult.feedback })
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
      toolCalls.map((tc) => this.executeSingleTool(tc, agent, signal)),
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

  private async executeSingleTool(
    tc: ToolCall,
    agent: Agent,
    signal: AbortSignal,
  ): Promise<ToolResult> {
    this.eventBus.emit(
      EventType.TOOL_START,
      { toolName: tc.name, args: tc.arguments },
      this.eventContext,
    )
    const toolStart = Date.now()
    try {
      const tool = this.resolveTool(tc, agent)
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
  }

  private resolveTool(tc: ToolCall, agent: Agent): Tool {
    const tool = agent.tools.find((t) => t.name === tc.name)
    if (!tool) {
      throw new Error(`Tool "${tc.name}" not found`)
    }
    return tool
  }
}
