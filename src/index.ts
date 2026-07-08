#!/usr/bin/env -S node --import tsx/esm
import { CliProgram } from '@/app/cli/program.js'

/**
 * @module agent-runtime — CLI entry point and public API
 *
 * The package exposes a high‑level {@link Workflow} facade alongside the
 * lower‑level {@link Wire} bootstrap (considered **internal** for most users).
 */

export { Workflow } from '@/app/sdk/workflow.js'
export type {
  WorkflowConfig,
  WorkflowResult,
  RouteConfig,
  OrchestrateConfig,
  ParallelTask,
} from '@/app/sdk/workflow.js'

/** @internal */
export { Wire } from '@/wire/wire.js'
export type { WireConfig } from '@/wire/wire.js'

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
