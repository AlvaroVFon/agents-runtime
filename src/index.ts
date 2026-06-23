import { bootstrap } from './wire/wire.js'

async function Loop() {
  const runtime = bootstrap()
  console.log(runtime)

  while (true) {
    break
  }
}

Loop().catch((err) => {
  console.error('Error in Loop:', err)
  process.exit(1)
})
