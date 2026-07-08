import type { ModelResponse } from '@core/model/types.js'
import type { ToolCall } from '@core/tool/types.js'

export interface AgentOutput {
  reasoning: string
}

export interface PlanOutput extends AgentOutput {
  objective: string
  steps: Array<{
    id: string
    description: string
    agent: string
    expectedOutcome: string
    complexity: 'low' | 'medium' | 'high'
  }>
}

export interface ReviewOutput extends AgentOutput {
  approved: boolean
  feedback: string
  issues: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
    description: string
    suggestion?: string
  }>
}

export interface GeneralOutput extends AgentOutput {
  summary: string
  keyFindings?: string[]
}

export interface RouteOutput extends AgentOutput {
  classification: string
  targetAgent: string
  output: string
}

export interface OrchestrateOutput extends AgentOutput {
  subtasks: Array<{
    agent: string
    task: string
    output: string
  }>
  synthesis: string
}

export type ParseResult<T extends AgentOutput> =
  | { success: true; data: T }
  | { success: false; feedback: string }

export type AgentResult =
  | { kind: 'output'; output: AgentOutput; response: ModelResponse }
  | { kind: 'tool_calls'; toolCalls: ToolCall[]; response: ModelResponse }
  | { kind: 'parse_error'; feedback: string; response: ModelResponse }
