import type { Agent } from '@/core/agent/agent.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Tool } from '@/core/tool/tool.js'

export class SimpleAgent implements Agent {
  constructor(
    public readonly name: string,
    public readonly system: string,
    public readonly description: string,
    public readonly tools: Tool[],
  ) {}

  async execute(prompt: string, model: Model): Promise<ModelResponse> {
    return model.chat([
      { role: 'system', content: this.system },
      { role: 'user', content: prompt },
    ])
  }
}
