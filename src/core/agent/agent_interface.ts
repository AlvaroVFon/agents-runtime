import { OutputKind } from '@core/agent/agent_types.js'
import type { AgentOutput, ParseResult } from '@core/agent/agent_output_types.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import type { Message } from '@core/types/message_types.js'
import type { Tool } from '@core/tool/tool_interface.js'

export interface Agent {
  readonly name: string
  readonly system: string
  readonly description: string
  readonly tools: Tool[]
  readonly outputKind: OutputKind

  execute(messages: Message[], model: Model, signal?: AbortSignal): Promise<ModelResponse>
  parseOutput(content: string): ParseResult<AgentOutput>
}
