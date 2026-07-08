import type { Tool } from './tool_interface.js'
import type { ToolParameters, ToolResult } from './types.js'
import type { RuntimeFactory } from './runtime_factory_interface.js'
import { ToolName } from './tool_types.js'
import { StepLoop } from '@core/loop/step_loop.js'

export class DelegateAgentTool implements Tool {
  readonly name = ToolName.DELEGATE_AGENT
  readonly description =
    "Delegate a subtask to a specialist agent. Use this when a task requires a different agent's expertise. The target agent will execute the task and return results."
  readonly parameters: ToolParameters = {
    properties: {
      agentName: {
        type: 'string',
        description: 'The name of the specialist agent to delegate to',
      },
      task: {
        type: 'string',
        description: 'The task or question for the target agent',
      },
      context: {
        type: 'string',
        description: 'Optional context from previous steps',
        default: '',
      },
    },
    required: ['agentName', 'task'],
  }

  constructor(private readonly runtimeFactory: RuntimeFactory) {}

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    _signal?: AbortSignal,
  ): Promise<ToolResult> {
    const agentName = args['agentName']
    const task = args['task']

    if (typeof agentName !== 'string' || agentName.length === 0) {
      return { toolCallId, output: 'Error: "agentName" must be a non-empty string' }
    }
    if (typeof task !== 'string' || task.length === 0) {
      return { toolCallId, output: 'Error: "task" must be a non-empty string' }
    }

    try {
      const runtime = this.runtimeFactory.createRuntime()
      const loop = new StepLoop(runtime)
      const result = await loop.execute(agentName, task)

      return { toolCallId, output: result.output }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
