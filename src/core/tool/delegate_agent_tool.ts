import type { Tool } from './tool_interface.js'
import type { ToolParameters, ToolResult, ValidationResult } from './types.js'
import type { RuntimeFactory } from './runtime_factory_interface.js'
import { ToolDescription, ToolName } from './tool_types.js'
import { StepLoop } from '@core/loop/step_loop.js'
import { AgentName } from '@core/agent/agent_types.js'

interface DelegateAgentArgs {
  agentName: string
  task: string
  context: string
}

export class DelegateAgentTool implements Tool {
  readonly name = ToolName.DELEGATE_AGENT
  readonly description = ToolDescription.DELEGATE_AGENT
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

  constructor(
    private readonly runtimeFactory: RuntimeFactory,
    private readonly allowedTargets: AgentName[] = [],
  ) {}

  parse(args: Record<string, unknown>): ValidationResult<DelegateAgentArgs> {
    const agentName = args['agentName']
    const task = args['task']
    const context = args['context']

    if (typeof agentName !== 'string' || agentName.length === 0) {
      return { ok: false, error: '"agentName" must be a non-empty string' }
    }
    if (typeof task !== 'string' || task.length === 0) {
      return { ok: false, error: '"task" must be a non-empty string' }
    }

    return {
      ok: true,
      args: { agentName, task, context: typeof context === 'string' ? context : '' },
    }
  }

  safe(args: DelegateAgentArgs): ValidationResult<DelegateAgentArgs> {
    if (
      this.allowedTargets.length > 0 &&
      !this.allowedTargets.includes(args.agentName as AgentName)
    ) {
      return {
        ok: false,
        error: `Agent '${args.agentName}' is not in the allowed delegation targets`,
      }
    }
    return { ok: true, args }
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    if (signal?.aborted) {
      return { toolCallId, output: 'Error: Tool execution was aborted' }
    }

    const parsed = this.parse(args)
    if (!parsed.ok) {
      return { toolCallId, output: `Error: ${parsed.error}` }
    }
    const safe = this.safe(parsed.args)
    if (!safe.ok) {
      return { toolCallId, output: `Error: ${safe.error}` }
    }
    return this.run(safe.args, toolCallId, signal)
  }

  private async run(
    args: DelegateAgentArgs,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    try {
      const task = args.context ? `${args.context}\n\n${args.task}` : args.task
      const runtime = this.runtimeFactory.createRuntime(undefined, signal)
      const loop = new StepLoop(runtime)
      const result = await loop.execute(args.agentName, task)

      return { toolCallId, output: result.output }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
