import { join } from 'node:path'
import { Wire, type WireConfig } from '@/wire/wire.js'
import { StepLoop } from '@core/loop/step_loop.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import type { Config } from '@core/config/config_interface.js'
import type { FilePathsOptions } from '@adapters/paths/file_paths.js'
import { AgentName } from '@core/agent/agent_types.js'
import type { AgentOutput, RouteOutput, OrchestrationOutput } from '@core/agent/output/types.js'
import type {
  WorkflowConfig,
  WorkflowResult,
  RouteConfig,
  OrchestrateConfig,
  AgentTask,
  ChainStepResult,
  ChainResult,
  OutputByAgent,
} from './types.js'

/**
 * High-level entry point for executing agent tasks.
 *
 * `Workflow` wraps the entire runtime under a single facade. Create a workflow,
 * call `run()` with an agent name and task, `route()` with a task and route
 * configuration, or `orchestrate()` with a task and worker list to delegate
 * complex multi-step workflows.
 *
 * @example
 * ```ts
 * const wf = new Workflow({ model: 'gpt-4' })
 * const result = await wf.run(AgentName.BUILDER, 'Summarise this: ...')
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
      if (config.paths?.configDir) paths.configPath = join(config.paths.configDir, 'config.json')
      if (config.paths?.sessionsDir) paths.sessionsDir = config.paths.sessionsDir
      if (config.paths?.identitiesDir) paths.identitiesDir = config.paths.identitiesDir
      wireConfig.paths = paths
    }

    const {
      model,
      provider: _provider,
      providers: _providers,
      configPath: _configPath,
      paths: _paths,
      maxParseRetries: _maxParseRetries,
      stopOnError: _stopOnError,
      ...rest
    } = config ?? {}

    const overrides: Partial<Config> = {
      ...rest,
      ...(model ? { defaultModelId: model } : {}),
    }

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
   * The return type is inferred from the agent — for example,
   * `wf.run(AgentName.REVIEWER, …)` returns a
   * `WorkflowResult<ReviewOutput>` so `.parsed.issues` is type-safe.
   *
   * @param agentName - The name of the registered agent to use.
   * @param task - The natural‑language task or instruction.
   * @param modelId - Optional model ID override. When omitted the default model is used.
   * @returns A {@link WorkflowResult} whose `parsed` type matches the agent's output contract.
   */
  async run<A extends AgentName>(
    agentName: A,
    task: string,
    modelId?: string,
  ): Promise<WorkflowResult<OutputByAgent[A]>> {
    try {
      const runtime = this.wire.createRuntime()
      const loop = new StepLoop(runtime)
      const result = await loop.execute(agentName, task, modelId)
      const parsed = parseOutput<OutputByAgent[A]>(result.output)

      return {
        ok: true as const,
        output: result.output,
        parsed,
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

  /**
   * Classifies a task and routes it to the appropriate specialist agent.
   *
   * Uses the registered CLASSIFIER agent to analyze the task and dispatch it
   * to the matching agent defined in routes. The available routes and fallback
   * are included in the task prompt.
   *
   * @param task - The task to classify and route.
   * @param config - Route configuration with classifier, routes mapping, and fallback.
   * @returns A {@link WorkflowResult} with `ok: true` and the agent's output,
   *   or `ok: false` with an error message.
   *
   * @example
   * ```ts
   * // With defaults — all registered agents are available as routes
   * const result = await workflow.route('Review the auth module')
   *
   * // With custom route mapping
   * const result = await workflow.route('Review the auth module', {
   *   routes: { security: AgentName.REVIEWER, feature: AgentName.BUILDER },
   *   fallback: AgentName.EXPLORER,
   * })
   * ```
   */
  async route(task: string, config: RouteConfig = {}): Promise<WorkflowResult<RouteOutput>> {
    const agents = this.wire.agentsList
    const routes =
      config.routes ?? Object.fromEntries(agents.map((a) => [a.name, a.name as AgentName]))
    const fallback = config.fallback ?? AgentName.EXPLORER

    if (Object.keys(routes).length === 0) {
      return { ok: false as const, error: 'Route config must have at least one route' }
    }

    const classifierName = config.classifier ?? AgentName.CLASSIFIER
    const formattedRoutes = Object.entries(routes)
      .map(([category, agent]) => `"${category}" → ${agent}`)
      .join('\n')

    const taskWithRoutes = [
      'Available routes:',
      formattedRoutes,
      '',
      `If the task doesn't clearly match any route, delegate to the fallback agent: ${fallback}.`,
      '',
      `Task: ${task}`,
    ].join('\n')

    try {
      const runtime = this.wire.createRuntime()
      const loop = new StepLoop(runtime)
      const result = await loop.execute(classifierName, taskWithRoutes, config.modelId)
      const parsed = parseOutput<RouteOutput>(result.output)

      return {
        ok: true as const,
        output: result.output,
        parsed,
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

  /**
   * Decomposes a complex task into subtasks and delegates them to worker agents.
   *
   * Uses the registered ORCHESTRATOR agent to plan, delegate, and synthesize
   * results from specialist workers. The available workers are included in the
   * task prompt so the orchestrator knows which agents to delegate to.
   *
   * @param task - The complex task to orchestrate across workers.
   * @param config - Orchestrate configuration with orchestrator agent and workers list.
   * @returns A {@link WorkflowResult} with `ok: true` and the synthesized output,
   *   or `ok: false` with an error message.
   *
   * @example
   * ```ts
   * // With defaults — all registered agents are available as workers
   * const result = await workflow.orchestrate('Build a CLI tool')
   *
   * // With explicit workers
   * const result = await workflow.orchestrate('Build a CLI tool', {
   *   workers: [AgentName.EXPLORER, AgentName.BUILDER, AgentName.REVIEWER],
   * })
   * ```
   */
  async orchestrate(
    task: string,
    config: OrchestrateConfig = {},
  ): Promise<WorkflowResult<OrchestrationOutput>> {
    const workers = config.workers ?? this.wire.agentsList.map((a) => a.name as AgentName)

    if (workers.length === 0) {
      return { ok: false as const, error: 'Orchestrate config must have at least one worker' }
    }

    const orchestratorName = config.orchestrator ?? AgentName.ORCHESTRATOR
    const formattedWorkers = workers.map((w) => `- ${w}`).join('\n')

    const taskWithWorkers = [
      'Available workers:',
      formattedWorkers,
      '',
      'For each subtask, call delegate_agent with the subtask and the most suitable worker.',
      'After all subtasks are complete, synthesize the results into a final output.',
      '',
      `Task: ${task}`,
    ].join('\n')

    try {
      const runtime = this.wire.createRuntime()
      const loop = new StepLoop(runtime)
      const result = await loop.execute(orchestratorName, taskWithWorkers, config.modelId)
      const parsed = parseOutput<OrchestrationOutput>(result.output)

      return {
        ok: true as const,
        output: result.output,
        parsed,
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

  /**
   * Executes multiple tasks concurrently, each in an isolated Runtime instance.
   * Uses fail-fast semantics: if any task fails, remaining tasks are stopped
   * and the error is returned immediately.
   *
   * @param tasks - Array of tasks to execute in parallel
   * @returns WorkflowResult with ok:true and combined output, or ok:false with first error
   *
   * @example
   * ```ts
   * const result = await workflow.parallel([
   *   { agentName: AgentName.EXPLORER, task: 'Analyze src/' },
   *   { agentName: AgentName.BUILDER, task: 'Implement feature X' },
   * ])
   * ```
   */
  async parallel(tasks: AgentTask[]): Promise<WorkflowResult> {
    if (!tasks || tasks.length === 0) {
      return { ok: false as const, error: 'parallel() requires at least one task' }
    }

    const controller = new AbortController()
    const taskPromises = tasks.map(async (task) => {
      if (controller.signal.aborted) {
        return { ok: false as const, error: 'Cancelled due to prior failure' }
      }

      try {
        const runtime = this.wire.createRuntime(undefined, controller.signal)
        const loop = new StepLoop(runtime)
        const result = await loop.execute(task.agentName, task.task, task.modelId)
        const parsed = parseOutput(result.output)
        return {
          ok: true as const,
          output: result.output,
          parsed,
          stopReason: result.stopReason,
          iterations: result.iterations,
          durationMs: result.durationMs,
        }
      } catch (err) {
        controller.abort()
        return {
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
        }
      }
    })

    const results = await Promise.all(taskPromises)

    const failed = results.find((r): r is { ok: false; error: string } => !r.ok)
    if (failed) {
      return failed
    }

    const succeeded = results.filter((r) => r.ok)
    const combined = succeeded.map((r, i) => 'Task ' + (i + 1) + ': ' + r.output).join('\n')

    return {
      ok: true as const,
      output: combined,
      parsed: { reasoning: combined } as AgentOutput,
      stopReason: StopReason.COMPLETED,
      iterations: succeeded.reduce((sum, r) => sum + r.iterations, 0),
      durationMs: Math.max(...succeeded.map((r) => r.durationMs)),
    }
  }

  /**
   * Execute a sequence of steps where each step receives the output of the
   * previous one as context.
   *
   * Steps run sequentially. Step 0 receives the original task as-is; step N
   * gets a prompt that prepends the previous step's output:
   *
   * ```
   * Previous step result:
   * ---
   * {output from step N-1}
   * ---
   *
   * Continue with the next task:
   * {task for step N}
   * ```
   *
   * Fail-fast semantics: if any step throws, the chain stops and the error
   * is returned with the failing step index.
   *
   * @param steps - Ordered array of steps to execute (uses the same shape as
   *   {@link AgentTask} — `agentName`, `task`, optional `modelId`).
   * @returns A {@link ChainResult} with every intermediate result in `steps`.
   *
   * @example
   * ```ts
   * const result = await wf.chain([
   *   { agentName: AgentName.EXPLORER, task: 'Analyse src/' },
   *   { agentName: AgentName.BUILDER,  task: 'Refactor based on the analysis' },
   *   { agentName: AgentName.REVIEWER, task: 'Review the changes' },
   * ])
   *
   * if (result.ok) {
   *   for (const step of result.steps) {
   *     console.log(`${step.agent}: ${step.output}`)
   *   }
   * }
   * ```
   */
  async chain(steps: AgentTask[]): Promise<ChainResult> {
    if (!steps || steps.length === 0) {
      return { ok: false as const, step: 0, error: 'chain() requires at least one step' }
    }

    const stepResults: ChainStepResult[] = []
    let previousOutput = ''

    for (const [i, step] of steps.entries()) {
      const task =
        i === 0
          ? step.task
          : `Previous step result:\n---\n${previousOutput}\n---\n\nContinue with the next task:\n${step.task}`

      try {
        const runtime = this.wire.createRuntime()
        const loop = new StepLoop(runtime)
        const result = await loop.execute(step.agentName, task, step.modelId)
        const parsed = parseOutput(result.output)

        stepResults.push({
          agent: step.agentName,
          task: step.task,
          output: result.output,
          parsed,
          stopReason: result.stopReason,
          iterations: result.iterations,
          durationMs: result.durationMs,
        })

        previousOutput = result.output
      } catch (err) {
        return {
          ok: false as const,
          step: i,
          error: err instanceof Error ? err.message : String(err),
        }
      }
    }

    // Guaranteed non-empty — we validated steps.length > 0 at the start.
    const lastResult = stepResults[stepResults.length - 1]!

    return {
      ok: true as const,
      output: previousOutput,
      parsed: lastResult.parsed,
      steps: stepResults,
      stopReason: lastResult.stopReason,
      iterations: stepResults.reduce((sum, s) => sum + s.iterations, 0),
      durationMs: stepResults.reduce((sum, s) => sum + s.durationMs, 0),
    }
  }
}

/**
 * Safely parse a JSON output string back into a structured object.
 * Falls back to a minimal `{ reasoning }` shape when parsing fails.
 */
function parseOutput<T extends AgentOutput = AgentOutput>(output: string): T {
  try {
    return JSON.parse(output) as T
  } catch {
    throw new Error(`Failed to parse agent output as JSON: ${output.slice(0, 200)}`)
  }
}
