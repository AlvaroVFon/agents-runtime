import type { Tool } from './tool_interface.js'
import type { ToolParameters, ToolResult } from './types.js'
import type { RuntimeFactory } from './runtime_factory_interface.js'
import { ToolName } from './tool_types.js'
import { StepLoop } from '@core/loop/step_loop.js'

/**
 * Tool that delegates a subtask to a specialist agent.
 *
 * Creates a fresh {@link Runtime} via the {@link RuntimeFactory} for each
 * delegation, runs the target agent through a {@link StepLoop}, and returns
 * the agent's output.
 *
 * Only intended for meta‑agents (classifier, orchestrator) that coordinate
 * work across multiple specialist agents. Worker agents must not receive
 * this tool.
 */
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

  /**
   * Execute a delegation by creating a fresh Runtime and running the target
   * agent via StepLoop.
   *
   * @param args - Must include `agentName` (string) and `task` (string).
   *   Optional `context` is prepended to the task if present.
   * @param toolCallId - Unique identifier for this tool call.
   * @param _signal - Optional abort signal (forwarded to StepLoop).
   * @returns A ToolResult with the agent's output, or an error message.
   */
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
