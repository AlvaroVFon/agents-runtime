import type { Agent } from '@core/agent/agent_interface.js'
import type { AgentResult } from '@core/agent/agent_output_types.js'
import type { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import type { Model } from '@core/model/model_interface.js'
import { Role, type Message } from '@core/types/message_types.js'
import type { Tool } from '@core/tool/tool_interface.js'
import { IdentityContext } from '@core/identities/identity_context.js'

export class SimpleAgent implements Agent {
  constructor(
    public readonly name: string,
    public readonly system: string,
    public readonly description: string,
    public readonly tools: Tool[],
    public readonly outputKind: OutputKind,
    private readonly outputParser: OutputParser,
    private readonly identityContext: IdentityContext,
  ) {}

  async execute(messages: Message[], model: Model, signal?: AbortSignal): Promise<AgentResult> {
    const response = await model.chat(
      [{ role: Role.SYSTEM, content: this.buildSystemContent() }, ...messages],
      signal ? { signal } : undefined,
    )

    if (response.toolCalls?.length) {
      return { kind: 'tool_calls', toolCalls: response.toolCalls, response }
    }

    const parseResult = this.outputParser.parse(response.content, this.outputKind)
    if (parseResult.success) {
      return { kind: 'output', output: parseResult.data, response }
    }

    return { kind: 'parse_error', feedback: parseResult.feedback, response }
  }

  private buildSystemContent(): string {
    if (this.identityContext.isEmpty) {
      return this.system
    }
    return `${this.system}\n\n${this.identityContext.buildIdentityBlock()}`
  }
}
