import { randomUUID } from 'node:crypto'
import type { RuntimeConfig } from './runtime.interfaces.js'

export class ExecutionContext {
  readonly traceId: string
  readonly sessionId: string
  readonly startTime: number
  readonly config: RuntimeConfig
  readonly abortSignal: AbortSignal

  private readonly abortController: AbortController

  private constructor(props: {
    traceId: string
    sessionId: string
    config: RuntimeConfig
    abortController: AbortController
  }) {
    this.traceId = props.traceId
    this.sessionId = props.sessionId
    this.config = props.config
    this.abortController = props.abortController
    this.abortSignal = this.abortController.signal
    this.startTime = Date.now()
  }

  static create(config: RuntimeConfig, sessionId?: string): ExecutionContext {
    return new ExecutionContext({
      traceId: randomUUID(),
      sessionId: sessionId ?? randomUUID(),
      config,
      abortController: new AbortController(),
    })
  }

  cancel(): void {
    this.abortController.abort()
  }

  get isCancelled(): boolean {
    return this.abortController.signal.aborted
  }
}
