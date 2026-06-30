import type { RuntimeResult } from '@core/runtime/runtime_interfaces.js'

export interface Loop {
  execute(agentName: string, task: string, modelId?: string): Promise<RuntimeResult>
}
