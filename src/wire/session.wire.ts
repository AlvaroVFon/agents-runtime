import { randomUUID } from 'node:crypto'
import type { ConfigService } from '@/core/config/config.interface.js'

export interface SessionInfo {
  sessionId: string
  sessionDir: string
}

export class SessionWire {
  readonly sessionId: string = randomUUID()

  constructor(private readonly config: ConfigService) {}

  initialize(): SessionInfo {
    const sessionDir = this.config.get('sessionsDir')
    console.log(`Session: ${this.sessionId}
  config/ → ${sessionDir}
  logs/   → ${sessionDir}/logs/
  events/ → ${sessionDir}/events/`)
    return { sessionId: this.sessionId, sessionDir }
  }
}
