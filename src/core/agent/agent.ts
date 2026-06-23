import type { Model } from '@/core/model/model.interface.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Tool } from '@/core/tool/tool.js'

export interface Agent {
  readonly name: string
  readonly system: string
  readonly description: string
  readonly tools: Tool[]

  execute(prompt: string, model: Model): Promise<ModelResponse>
}
