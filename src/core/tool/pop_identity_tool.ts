import type { Tool } from '@core/tool/tool_interface.js'
import type { ToolParameters, ToolResult } from '@core/tool/types.js'
import { ToolDescription, ToolName } from '@core/tool/tool_types.js'
import type { IdentityContext } from '@core/identities/identity_context.js'

export class PopIdentityTool implements Tool {
  readonly name = ToolName.POP_IDENTITY
  readonly description = ToolDescription.POP_IDENTITY
  readonly parameters: ToolParameters = {
    properties: {},
  }

  constructor(private readonly context: IdentityContext) {}

  async execute(
    _args: Record<string, unknown>,
    toolCallId: string,
    _signal?: AbortSignal,
  ): Promise<ToolResult> {
    const popped = this.context.pop()
    if (popped === undefined) {
      return { toolCallId, output: '← No identities to pop.' }
    }

    const current = this.context.current
    if (current === undefined) {
      return {
        toolCallId,
        output: `← Popped **${popped.name}**. No identities remain active.`,
      }
    }

    return {
      toolCallId,
      output: `← Popped **${popped.name}**. Returned to **${current.name}**.`,
    }
  }
}
