import { AgentName } from '@/core/agent/agent.types.js'
import type { ConfigService } from '@/core/config/config.interface.js'
import type { RuntimeResult } from '@/core/runtime/runtime.interfaces.js'
import { DefaultConfigService } from '@/adapters/config/config_service.adapter.js'
import { Wire } from './wire/wire.js'

const DEFAULT_TASK =
  'Review src/ for code smells and anti-patterns. ' +
  'Use the senior-reviewer identity. Provide a markdown report with severity-ranked findings.'

const USAGE = `agent-runtime — pedagogical agent runtime CLI

Usage:
  pnpm start [agent] [model] [task]
  pnpm start --help

Arguments:
  agent   Agent name: planner | builder | explorer | general | reviewer
          (default: builder, or AGENT_NAME env)
  model   Model id (provider:model format, e.g. ollama:llama3.1:8b)
          (default: defaultModelId from config)
  task    Free-form task description
          (default: an internal review demo)

Environment:
  AGENT_NAME    Default agent name
  AGENT_MODEL   Default model id
  OLLAMA_HOST   Ollama endpoint
  OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL  OpenAI-compatible provider
  IDENTITIES_DIR  Path to identities directory
  CONFIG_PATH    Path to config JSON file
`

interface CliArgs {
  agent: AgentName
  model: string
  task: string
}

function parseArgs(argv: string[], config: ConfigService): CliArgs {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(USAGE)
    process.exit(0)
  }

  const agentRaw = argv[0] ?? process.env['AGENT_NAME'] ?? AgentName.BUILDER
  const agent = parseAgentName(agentRaw)

  const model = argv[1] ?? process.env['AGENT_MODEL'] ?? config.get('defaultModelId')

  const task = argv[2] ?? DEFAULT_TASK

  return { agent, model, task }
}

function parseAgentName(raw: string): AgentName {
  const values = Object.values(AgentName) as string[]
  if (!values.includes(raw)) {
    const known = values.join(', ')
    throw new Error(`Unknown agent name: "${raw}". Known agents: ${known}`)
  }
  return raw as AgentName
}

function formatResult(result: RuntimeResult): string {
  const seconds = (result.durationMs / 1000).toFixed(2)
  const tokens = result.usage.totalTokens.toLocaleString('en-US')
  return [
    '',
    '─'.repeat(72),
    '  RESULT',
    '─'.repeat(72),
    `  Stop reason:   ${result.stopReason}`,
    `  Iterations:    ${result.iterations}`,
    `  Tool calls:    ${result.toolCallsExecuted}`,
    `  Tokens used:   ${tokens} (prompt ${result.usage.promptTokens.toLocaleString('en-US')} / completion ${result.usage.completionTokens.toLocaleString('en-US')})`,
    `  Duration:      ${seconds}s`,
    '─'.repeat(72),
    '',
    result.output,
    '',
  ].join('\n')
}

async function main() {
  const config = new DefaultConfigService()
  const { agent, model, task } = parseArgs(process.argv.slice(2), config)

  process.stdout.write(
    `\nStarting run\n  agent: ${agent}\n  model: ${model}\n  task:  ${task.slice(0, 80)}${task.length > 80 ? '…' : ''}\n`,
  )

  const loop = new Wire().createLoop()
  const result = await loop.execute(agent, task, model)

  process.stdout.write(formatResult(result))

  if (result.stopReason !== 'completed') {
    process.stderr.write(`\n[warn] Loop stopped with reason: ${result.stopReason}\n`)
    process.exit(1)
  }
}

main().catch((err) => {
  process.stderr.write(`\nFatal error: ${err instanceof Error ? err.message : String(err)}\n`)
  if (err instanceof Error && err.stack) {
    process.stderr.write(`\n${err.stack}\n`)
  }
  process.exit(1)
})
