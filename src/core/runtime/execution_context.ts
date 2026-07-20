import { randomUUID } from 'node:crypto'
import type { RuntimeConfig } from './runtime_interfaces.js'

type _AbortSignal = AbortSignal

export class ExecutionContext {
  private abortController: AbortController
  abortSignal: _AbortSignal
  private config: RuntimeConfig
  traceId: string
  readonly sessionId: string

  constructor(config: RuntimeConfig, sessionId?: string, externalSignal?: AbortSignal) {
    this.abortController = new AbortController()
    this.abortSignal = this.abortController.signal
    this.config = config
    this.traceId = randomUUID()
    this.sessionId = sessionId ?? randomUUID()

    if (externalSignal && externalSignal.aborted) {
      this.abortController.abort()
    } else if (externalSignal) {
      externalSignal.addEventListener('abort', () => this.abortController.abort(), { once: true })
    }
  }

  reset(config: RuntimeConfig): void {
    this.abortController = new AbortController()
    this.abortSignal = this.abortController.signal
    this.config = config
    this.traceId = randomUUID()
  }

  cancel(): void {
    this.abortController.abort()
  }

  get isCancelled(): boolean {
    return this.abortSignal.aborted
  }
}
