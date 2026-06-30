import type { ConfigService } from '@core/config/config_interface.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'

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

  constructor(
    private readonly config: ConfigService,
    private readonly paths: RuntimePaths,
  ) {}

  initialize(): SessionInfo {
    const sessionDir = this.paths.sessionsDir
    const override = this.config.get('sessionsDir')
    const effective = override !== this.paths.sessionsDir ? override : sessionDir
    console.log(`Session: ${this.sessionId}
  root:     ${effective}
  events/   ${effective}/events/<id>.jsonl
  history/  ${effective}/history/<id>.jsonl
  metrics/  ${effective}/metrics/<id>.jsonl`)
    return { sessionId: this.sessionId, sessionDir: effective }
  }
}
