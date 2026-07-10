import { Command } from 'commander'
import { AgentName } from '@core/agent/agent_types.js'
import { Wire } from '@/wire/wire.js'
import { ResultFormatter } from '@/app/cli/formatters.js'
import { StepLoop } from '@core/loop/step_loop.js'

const DEFAULT_TASK =
  'Review src/ for code smells and anti-patterns. ' +
  'Use the senior-reviewer identity. Provide a markdown report with severity-ranked findings.'

export class RunCommand {
  private readonly formatter = new ResultFormatter()

  create(): Command {
    const cmd = new Command('run')
      .description('Execute a one-shot task with a single agent')
      .argument('[task]', 'task description')
      .option('-a, --agent <name>', `agent name (${Object.values(AgentName).join('|')})`)
      .option('-m, --model <id>', 'model id (e.g. ollama:llama3.1:8b)')

    const execute = this.execute.bind(this)
    cmd.action((taskArg, options) => execute(taskArg, options))

    return cmd
  }

  private async execute(
    taskArg: string | undefined,
    options: Record<string, unknown>,
  ): Promise<void> {
    const wire = new Wire()
    const runtime = wire.createRuntime()

    const agent = this.resolveAgent(options['agent'] as string | undefined)
    const model =
      (options['model'] as string | undefined) ??
      process.env['AGENT_MODEL'] ??
      wire.config.get('defaultModelId')
    const task = taskArg ?? process.env['TASK'] ?? DEFAULT_TASK

    const loop = new StepLoop(runtime)
    process.stdout.write(this.formatter.runHeader(agent, model, task))

    const result = await loop.execute(agent, task, model)
    process.stdout.write(this.formatter.result(result))

    if (result.stopReason !== 'completed') {
      process.exitCode = 1
    }
  }

  private resolveAgent(raw: string | undefined): string {
    if (raw === undefined) {
      return process.env['AGENT_NAME'] ?? AgentName.BUILDER
    }

    const values = Object.values(AgentName) as string[]
    if (!values.includes(raw)) {
      throw new Error(`Unknown agent name: "${raw}". Known agents: ${values.join(', ')}`)
    }
    return raw
  }
}
