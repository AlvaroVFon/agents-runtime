import type { Agent } from '@core/agent/agent_interface.js'
import type { AgentOutput, ParseResult } from '@core/agent/agent_output_types.js'
import type { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import { Role, type Message } from '@core/types/message_types.js'
import type { Tool } from '@core/tool/tool_interface.js'

export class SimpleAgent implements Agent {
  constructor(
    public readonly name: string,
    public readonly system: string,
    public readonly description: string,
    public readonly tools: Tool[],
    public readonly outputKind: OutputKind,
    private readonly outputParser: OutputParser,
  ) {}

  async execute(messages: Message[], model: Model, signal?: AbortSignal): Promise<ModelResponse> {
    return model.chat(
      [{ role: Role.SYSTEM, content: this.system }, ...messages],
      signal ? { signal } : undefined,
    )
  }

  parseOutput(content: string): ParseResult<AgentOutput> {
    return this.outputParser.parse(content, this.outputKind)
  }
}
