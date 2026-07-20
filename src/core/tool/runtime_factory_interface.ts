import type { Runtime } from '@core/runtime/runtime.js'
import type { Agent } from '@core/agent/agent_interface.js'

export interface RuntimeFactory {
  createRuntime(extraAgents?: Agent[], abortSignal?: AbortSignal): Runtime
}
