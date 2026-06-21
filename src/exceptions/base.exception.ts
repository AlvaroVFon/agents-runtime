export abstract class AppError extends Error {
  abstract readonly code: string
  readonly module: string
  readonly timestamp: string

  constructor(message: string, options?: ErrorOptions & { module?: string }) {
    super(message, options)
    this.name = this.constructor.name
    this.module = options?.module ?? 'unknown'
    this.timestamp = new Date().toISOString()
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      module: this.module,
      timestamp: this.timestamp,
      cause: this.cause instanceof Error ? this.cause.message : this.cause,
      stack: this.stack,
    }
  }
}
