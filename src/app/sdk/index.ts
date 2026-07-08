/**
 * @module agent-runtime/sdk — Public Workflow SDK
 *
 * Import workflow patterns from this entry point:
 *
 * ```typescript
 * import { Workflow } from 'agent-runtime/sdk'
 *
 * const wf = new Workflow({ model: 'llama3' })
 * const result = await wf.run('explorer', 'Analyze src/')
 * ```
 */

export { Workflow } from './workflow.js'
export type {
  WorkflowConfig,
  WorkflowResult,
  RouteConfig,
  OrchestrateConfig,
  ParallelTask,
} from './workflow.js'
