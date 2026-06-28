import type { Loop } from '@/core/loop/loop.interface.js'
import type { Runtime } from '@/core/runtime/runtime.js'
import { StopReason, type RuntimeResult } from '@/core/runtime/runtime.interfaces.js'

export class StepLoop implements Loop {
  constructor(private readonly runtime: Runtime) {}

  async execute(agentName: string, task: string, modelId?: string): Promise<RuntimeResult> {
    this.runtime.start(agentName, task, modelId)

    try {
      let result = await this.runtime.step()
      while (result.shouldContinue) {
        result = await this.runtime.step()
      }
      return this.runtime.finish(result.stopReason ?? StopReason.COMPLETED, result.response.content)
    } catch (err) {
      console.error('StepLoop error:', err)
      return this.runtime.stop()
    }
  }
}
