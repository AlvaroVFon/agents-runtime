import type { ConfigService } from '@/core/config/config.interface.js'

export interface SessionInfo {
  sessionId: string
  sessionDir: string
}

export class SessionWire {
  readonly sessionId: string = (() => {
    const d = new Date()
    const pad = (n: number) => n.toString().padStart(2, '0')
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  })()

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
