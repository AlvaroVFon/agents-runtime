/**
 * @module agent-runtime/sdk — Public Workflow SDK
 *
 * Import workflow patterns from this entry point:
 *
 * ```typescript
 * import { Workflow } from 'agent-runtime/sdk'
 *
 * const wf = new Workflow({ model: 'llama3' })
 * const  result = await wf.run(AgentName.EXPLORER, 'Analyze src/')
 * ```
 */

export { Workflow } from './workflow.js'
export type {
  WorkflowConfig,
  WorkflowResult,
  ExecutionResult,
  RouteConfig,
  OrchestrateConfig,
  AgentTask,
  ChainStepResult,
  ChainResult,
} from './types.js'
export { AgentName } from '@core/agent/agent_types.js'
export type {
  AgentOutput,
  PlanOutput,
  ReviewOutput,
  GeneralOutput,
  RouteOutput,
  OrchestrationOutput,
} from '@core/agent/output/types.js'
