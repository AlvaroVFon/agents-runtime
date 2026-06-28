import { AgentName } from '@/core/agent/agent_definitions.js'
import { Wire } from './wire/wire.js'

async function main() {
  const modelId = process.argv[2] ?? 'opencode-go/deepseek-v4-flash'
  const loop = new Wire().createLoop()

  console.log(`Starting loop with agent=${AgentName.BUILDER} model=${modelId}`)
  const result = await loop.execute(
    AgentName.BUILDER,
    'Review index.ts and wire.ts and provide a code evaluation of the code quality, maintainability, and potential improvements. Expected output is a markdown report with a summary and detailed analysis.',
    modelId,
  )

  console.log(JSON.stringify(result, null, 2))

  if (result.stopReason !== 'completed') {
    console.warn(`Loop stopped with reason: ${result.stopReason}`)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('Fatal error:', err instanceof Error ? err.message : err)
  if (err instanceof Error && err.stack) {
    console.error('Stack:', err.stack)
  }
  process.exit(1)
})
