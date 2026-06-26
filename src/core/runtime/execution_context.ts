import { randomUUID } from 'node:crypto'
import type { RuntimeConfig } from './runtime.interfaces.js'

// Workaround: TS4029 — @types/node defines AbortSignal in a synthetic module
// that can't be referenced in declarations with verbatimModuleSyntax + declaration.
type _AbortSignal = AbortSignal

export class ExecutionContext {
  readonly abortSignal: _AbortSignal
  private readonly abortController: AbortController
  readonly config: RuntimeConfig

  traceId!: string
  sessionId!: string
  startTime!: number

  constructor(config: RuntimeConfig, sessionId?: string) {
    this.abortController = new AbortController()
    this.abortSignal = this.abortController.signal
    this.config = config
    this.initialize(sessionId)
  }

  private initialize(sessionId?: string): void {
    this.traceId = randomUUID()
    this.sessionId = sessionId ?? randomUUID()
    this.startTime = Date.now()
  }

  cancel(): void {
    this.abortController.abort()
  }

  get isCancelled(): boolean {
    return this.abortController.signal.aborted
  }
}
