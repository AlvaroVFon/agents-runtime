#!/usr/bin/env -S node --import tsx/esm
import { CliProgram } from '@/app/cli/program.js'

async function main() {
  const program = new CliProgram()
  await program.parse(process.argv)
}

main().catch((err) => {
  process.stderr.write(`\nFatal error: ${err instanceof Error ? err.message : String(err)}\n`)
  if (err instanceof Error && err.stack) {
    process.stderr.write(`\n${err.stack}\n`)
  }
  process.exit(1)
})
