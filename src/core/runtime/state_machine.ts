import { RuntimeStatus, type RuntimeState } from './runtime_interfaces.js'

export class RuntimeStateMachine {
  private state: RuntimeState

  constructor() {
    this.state = this.initialState()
  }

  getState(): RuntimeState {
    return { ...this.state }
  }

  start(agentName: string, task: string, modelId?: string): void {
    this.assertStatus(RuntimeStatus.IDLE)
    this.state = {
      status: RuntimeStatus.RUNNING,
      agentName,
      task,
      modelId: modelId ?? null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      parseRetries: 0,
      startTime: Date.now(),
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }
  }

  incrementIteration(): void {
    this.assertStatus(RuntimeStatus.RUNNING)
    this.state.currentIteration++
  }

  accumulateUsage(promptTokens: number, completionTokens: number, totalTokens: number): void {
    this.state.accumulatedUsage.promptTokens += promptTokens
    this.state.accumulatedUsage.completionTokens += completionTokens
    this.state.accumulatedUsage.totalTokens += totalTokens
  }

  addToolCalls(count: number): void {
    this.state.toolCallsExecuted += count
  }

  incrementParseRetries(): number {
    return ++this.state.parseRetries
  }

  switchAgent(agentName: string, task: string): void {
    this.assertStatus(RuntimeStatus.RUNNING)
    this.state.agentName = agentName
    this.state.task = task
    this.state.parseRetries = 0
  }

  setError(): void {
    this.state.status = RuntimeStatus.ERROR
  }

  setIdle(): void {
    this.state.status = RuntimeStatus.IDLE
  }

  setPaused(): void {
    this.assertStatus(RuntimeStatus.RUNNING)
    this.state.status = RuntimeStatus.PAUSED
  }

  setRunning(): void {
    this.assertStatus(RuntimeStatus.PAUSED)
    this.state.status = RuntimeStatus.RUNNING
  }

  isPaused(): boolean {
    return this.state.status === RuntimeStatus.PAUSED
  }

  private assertStatus(expected: RuntimeStatus): void {
    if (this.state.status !== expected) {
      throw new Error(`Expected status '${expected}' but got '${this.state.status}'`)
    }
  }

  private initialState(): RuntimeState {
    return {
      status: RuntimeStatus.IDLE,
      agentName: null,
      task: null,
      modelId: null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      parseRetries: 0,
      startTime: null,
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }
  }
}
