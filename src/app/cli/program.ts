import { Command } from 'commander'
import { RunCommand } from '@/app/cli/commands/run.js'
import { PipelineCommand } from '@/app/cli/commands/pipeline.js'
import { InspectCommand } from '@/app/cli/commands/inspect.js'

const DESCRIPTION =
  'Pedagogical agent runtime — hexagonal architecture, ' +
  'swappable LLM providers, tool system, and reasoning profiles'

const ENV_HELP = `Environment variables:
  AGENT_NAME                Default agent name (default: builder)
  AGENT_MODEL               Default model id
  TASK                      Default task description
  OLLAMA_HOST               Ollama endpoint (default: http://127.0.0.1:11434)
  OPENAI_API_KEY            OpenAI-compatible API key
  OPENAI_BASE_URL           OpenAI-compatible base URL
  OPENAI_MODEL              OpenAI model id
  AGENT_RUNTIME_HOME        Package root (auto-detected via findUp; override only if needed)
  AGENT_RUNTIME_CONFIG      Path to config JSON file (default: <runtimeHome>/config.json)
  AGENT_RUNTIME_SESSIONS_DIR  Override sessions directory (default: <runtimeHome>/sessions)
  AGENT_RUNTIME_LOGS_DIR      Override logs directory (default: <runtimeHome>/logs)`

export class CliProgram {
  private readonly program: Command

  constructor() {
    this.program = new Command()
      .name('agent-runtime')
      .description(DESCRIPTION)
      .version('1.0.0')
      .addHelpText('after', `\n${ENV_HELP}`)

    this.program.addCommand(new RunCommand().create(), { isDefault: true })
    this.program.addCommand(new PipelineCommand().create())
    this.program.addCommand(new InspectCommand().create())
  }

  async parse(argv: string[]): Promise<void> {
    await this.program.parseAsync(argv)
  }
}
