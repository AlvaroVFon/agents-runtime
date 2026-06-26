import { AgentName } from '@/core/agent/agent_definitions.js'
import { createLoop } from './wire/wire.js'

async function main() {
  const modelId = process.argv[2] ?? 'qwen3.5:9b'
  const loop = createLoop()

  console.log(`Starting loop with agent=${AgentName.BUILDER} model=${modelId}`)
  const result = await loop.execute(
    AgentName.BUILDER,
    'Build a simple web scraper using Node.js and cheerio',
    modelId,
  )

  console.log(JSON.stringify(result, null, 2))

  if (result.stopReason !== 'completed') {
    console.warn(`Loop stopped with reason: ${result.stopReason}`)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('Fatal error:', err)
  process.exit(1)
})
