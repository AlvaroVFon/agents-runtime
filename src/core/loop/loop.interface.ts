import type { RuntimeResult } from '@/core/runtime/runtime.interfaces.js'

export interface Loop {
  execute(agentName: string, task: string, modelId?: string): Promise<RuntimeResult>
}
