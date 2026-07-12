import { StopReason } from '@core/runtime/runtime_interfaces.js'
import type {
  AgentOutput,
  GeneralOutput,
  PlanOutput,
  ReviewOutput,
  RouteOutput,
  OrchestrationOutput,
} from '@core/agent/output/types.js'
import type { Config } from '@core/config/config_interface.js'
import { AgentName } from '@core/agent/agent_types.js'

/**
 * Maps each {@link AgentName} to the concrete output type its `.parsed` field
 * returns. Lets callers access structured output without manual parsing.
 *
 * @example
 * ```ts
 * const result = await wf.run(AgentName.REVIEWER, 'Review auth')
 * if (result.ok) {
 *   // result.parsed is ReviewOutput — type-safe access to .issues, .verdict
 *   console.log(result.parsed.issues)
 * }
 * ```
 */
export type OutputByAgent = {
  [AgentName.PLANNER]: PlanOutput
  [AgentName.REVIEWER]: ReviewOutput
  [AgentName.BUILDER]: GeneralOutput
  [AgentName.EXPLORER]: GeneralOutput
  [AgentName.CLASSIFIER]: RouteOutput
  [AgentName.ORCHESTRATOR]: OrchestrationOutput
}

/**
 * Configuration options for creating a {@link Workflow}.
 *
 * All fields are optional — defaults are pulled from the project's config file
 * or environment variables.
 *
 * Extends {@link Config} so any config key (e.g. `openaiApiKey`, `sessionsDir`,
 * `logger`) can be overridden directly. The recommended path for sensitive
 * values is still `.env` or a JSON config file — this is a convenience for
 * programmatic control.
 */
export interface WorkflowConfig extends Partial<Config> {
  /**
   * Shorthand for `defaultModelId`. When both are set, `model` wins.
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
 * Fields common to every successful execution result.
 * Shared by {@link WorkflowResult}, {@link ChainStepResult}, and
 * {@link ChainResult} so consumers can access `output`/`parsed`/`durationMs`
 * consistently regardless of the execution mode.
 *
 * @typeParam T - The concrete parsed output type (defaults to {@link AgentOutput}).
 */
export interface ExecutionResult<T extends AgentOutput = AgentOutput> {
  /** Raw output string — suitable for LLM prompts, logs, or display. */
  output: string
  /**
   * Structured, parsed output matching the agent's {@link OutputKind}.
   * - `reviewer` → {@link ReviewOutput}
   * - `builder` / `explorer` → {@link GeneralOutput}
   * - `classifier` → {@link RouteOutput}
   * - `orchestrator` → {@link OrchestrationOutput}
   * - `planner` → {@link PlanOutput}
   */
  parsed: T
  stopReason: StopReason
  iterations: number
  durationMs: number
}

/**
 * Discriminated union returned by {@link Workflow.run}, {@link Workflow.route},
 * and {@link Workflow.orchestrate}.
 *
 * - `{ ok: true }` — execution completed with `output` (raw string for LLM
 *   consumption) and `parsed` (structured, type-safe object).
 * - `{ ok: false }` — execution failed with an error message.
 *
 * @typeParam T - The concrete parsed output type, inferred from the agent
 *   via {@link OutputByAgent}. Access fields like `.issues`, `.steps`, or
 *   `.finalSummary` without manual parsing.
 */
export type WorkflowResult<T extends AgentOutput = AgentOutput> =
  | ({ ok: true } & ExecutionResult<T>)
  | { ok: false; error: string }

/**
 * Configuration for the {@link Workflow.route} method.
 * Defines how tasks are classified and routed to specialist agents.
 */
export interface RouteConfig {
  /** Agent name that classifies the task (default: 'classifier'). */
  classifier?: AgentName
  /** Mapping of task categories to agent names. When omitted, all registered agents are available as target routes. */
  routes?: Record<string, AgentName>
  /** Fallback agent when classification doesn't match any known category (default: 'explorer'). */
  fallback?: AgentName
  /** Optional model override for this execution. */
  modelId?: string
}

/**
 * Configuration for the {@link Workflow.orchestrate} method.
 * Defines how tasks are decomposed and delegated to worker agents.
 */
export interface OrchestrateConfig {
  /** Agent name that orchestrates the workflow (default: 'orchestrator'). */
  orchestrator?: AgentName
  /** List of available worker agents that subtasks can be delegated to. When omitted, all registered agents are available. */
  workers?: AgentName[]
  /** Maximum review cycles if using a review loop (default: 3). */
  maxReviewCycles?: number
  /** Optional model override for this execution. */
  modelId?: string
}

/**
 * A single task assigned to an agent.
 *
 * Reused by {@link Workflow.parallel} (concurrent execution) and
 * {@link Workflow.chain} (sequential execution with context passing).
 * Each task runs in its own isolated Runtime instance.
 */
export interface AgentTask {
  /** The agent to execute this task. */
  agentName: AgentName
  /** The natural‑language task or instruction. */
  task: string
  /** Optional model override for this task. */
  modelId?: string
}

/**
 * Result of a single completed step within a {@link Workflow.chain} call.
 * Extends {@link ExecutionResult} so every step exposes `output`, `parsed`,
 * `stopReason`, `iterations`, and `durationMs` — the same base shape as
 * a successful {@link WorkflowResult}.
 */
export interface ChainStepResult extends ExecutionResult {
  /** The agent that executed this step. */
  agent: AgentName
  /** The original task passed to this step. */
  task: string
}

/**
 * Result of a {@link Workflow.chain} execution.
 *
 * - `{ ok: true }` — all steps completed; every inherited {@link ExecutionResult}
 *   field reflects the **last** step. `steps` contains every intermediate result.
 * - `{ ok: false }` — execution stopped at `step` with an error.
 */
export type ChainResult =
  | ({ ok: true; steps: ChainStepResult[] } & ExecutionResult)
  | { ok: false; step: number; error: string }
