import { Command } from 'commander'
import { Wire } from '@/wire/wire.js'
import { ResultFormatter } from '@/app/cli/formatters.js'
import { PlanBuildReviewLoop } from '@core/loop/plan_build_review_loop.js'

const DEFAULT_TASK =
  'Review src/ for code smells and anti-patterns. ' +
  'Use the senior-reviewer identity. Provide a markdown report with severity-ranked findings.'

export class PipelineCommand {
  private readonly formatter = new ResultFormatter()

  create(): Command {
    const cmd = new Command('pipeline')
      .description('Run the full plan-build-review pipeline')
      .argument('[task]', 'task description')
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

    const model =
      (options['model'] as string | undefined) ??
      process.env['AGENT_MODEL'] ??
      wire.config.get('defaultModelId')
    const task = taskArg ?? process.env['TASK'] ?? DEFAULT_TASK

    const loop = new PlanBuildReviewLoop(runtime, wire.eventBus, 3)
    process.stdout.write(this.formatter.runHeader('pipeline', model, task))

    const result = await loop.execute('planner', task, model)
    process.stdout.write(this.formatter.result(result))

    if (result.stopReason !== 'completed') {
      process.exitCode = 1
    }
  }
}
