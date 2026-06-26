import { randomUUID } from 'node:crypto'
import type { RuntimeConfig } from './runtime.interfaces.js'

// Workaround: TS4029 — @types/node defines AbortSignal in a synthetic module
// that can't be referenced in declarations with verbatimModuleSyntax + declaration.
type _AbortSignal = AbortSignal

export class ExecutionContext {
  private abortController: AbortController
  abortSignal: _AbortSignal
  private config: RuntimeConfig
  traceId!: string
  sessionId!: string

  constructor(config: RuntimeConfig, sessionId?: string) {
    this.abortController = new AbortController()
    this.abortSignal = this.abortController.signal
    this.config = config
    this.initialize(sessionId)
  }

  reset(config: RuntimeConfig, sessionId?: string): void {
    this.abortController = new AbortController()
    this.abortSignal = this.abortController.signal
    this.config = config
    this.initialize(sessionId)
  }

  private initialize(sessionId?: string): void {
    this.traceId = randomUUID()
    this.sessionId = sessionId ?? randomUUID()
  }

  cancel(): void {
    this.abortController.abort()
  }

  get isCancelled(): boolean {
    return this.abortController.signal.aborted
  }
}
