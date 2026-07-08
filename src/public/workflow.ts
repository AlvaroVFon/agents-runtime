import { Wire, type WireConfig } from '@/wire/wire.js'
import { StepLoop } from '@core/loop/step_loop.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import type { Config } from '@core/config/config_interface.js'
import type { FilePathsOptions } from '@adapters/paths/file_paths.js'

/**
 * Configuration options for creating a {@link Workflow}.
 *
 * All fields are optional — defaults are pulled from the project's config file
 * or environment variables.
 */
export interface WorkflowConfig {
  /**
   * Override the default model ID (maps to `defaultModelId` in config).
   * @example 'gpt-4'
   */
  model?: string

  /**
   * Inline provider definition for quick one-off setups.
   */
  provider?: {
    type: 'ollama' | 'openai'
    model: string
    baseUrl?: string
    apiKey?: string
  }

  /**
   * Reserved for multi-provider registration. Not yet implemented.
   * @internal
   */
  providers?: Array<{
    type: 'ollama' | 'openai'
    model: string
    baseUrl?: string
    apiKey?: string
  }>

  /**
   * Path to a JSON config file.
   */
  configPath?: string

  /**
   * Maximum loop iterations before the runtime stops.
   * @default 25
   */
  maxIterations?: number

  /** @internal */
  maxParseRetries?: number

  /** @internal */
  stopOnError?: boolean

  /**
   * Override runtime data directories.
   */
  paths?: {
    /** Directory for the config file (maps to `configPath` in `FilePathsOptions`). */
    configDir?: string
    /** Override the sessions directory. */
    sessionsDir?: string
    /** Override the identities directory. */
    identitiesDir?: string
  }
}

/**
 * Discriminated union returned by {@link Workflow.run}.
 *
 * - `{ ok: true }` — execution completed with a result
 * - `{ ok: false }` — execution failed with an error message
 */
export type WorkflowResult =
  | { ok: true; output: string; stopReason: StopReason; iterations: number; durationMs: number }
  | { ok: false; error: string }

/**
 * High-level entry point for executing agent tasks.
 *
 * `Workflow` wraps the entire runtime under a single facade. Create a workflow,
 * call `run()` with an agent name and task, and get back a structured result.
 *
 * @example
 * ```ts
 * const wf = new Workflow({ model: 'gpt-4' })
 * const result = await wf.run('general', 'Summarise this: ...')
 *
 * if (result.ok) {
 *   console.log(result.output)
 * } else {
 *   console.error(result.error)
 * }
 * ```
 */
export class Workflow {
  private readonly wire: Wire

  /**
   * @param config - Optional configuration overrides.
   */
  constructor(config?: WorkflowConfig) {
    const wireConfig: WireConfig = {}

    if (config?.configPath) {
      wireConfig.configPath = config.configPath
    }

    if (config?.paths?.configDir ?? config?.paths?.sessionsDir ?? config?.paths?.identitiesDir) {
      const paths: FilePathsOptions = {}
      if (config.paths?.configDir) paths.configPath = config.paths.configDir
      if (config.paths?.sessionsDir) paths.sessionsDir = config.paths.sessionsDir
      if (config.paths?.identitiesDir) paths.identitiesDir = config.paths.identitiesDir
      wireConfig.paths = paths
    }

    const overrides: Partial<Config> = {}
    if (config?.model) overrides.defaultModelId = config.model
    if (config?.maxIterations != null) overrides.maxIterations = config.maxIterations

    if (Object.keys(overrides).length > 0) {
      wireConfig.overrides = overrides
    }

    this.wire = new Wire(wireConfig)
  }

  /**
   * Execute a task using the specified agent.
   *
   * Creates a fresh {@link Runtime} via `Wire.createRuntime()`, runs the
   * task through `StepLoop`, and returns a {@link WorkflowResult}.
   *
   * @param agentName - The name of the registered agent to use.
   * @param task - The natural‑language task or instruction.
   * @param modelId - Optional model ID override. When omitted the default model is used.
   * @returns A {@link WorkflowResult} indicating success (`ok: true`) or failure (`ok: false`).
   */
  async run(agentName: string, task: string, modelId?: string): Promise<WorkflowResult> {
    try {
      const runtime = this.wire.createRuntime()
      const loop = new StepLoop(runtime)
      const result = await loop.execute(agentName, task, modelId)

      return {
        ok: true as const,
        output: result.output,
        stopReason: result.stopReason,
        iterations: result.iterations,
        durationMs: result.durationMs,
      }
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }
}
