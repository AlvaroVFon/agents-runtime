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

export type ParseResult<T extends AgentOutput> =
  | { success: true; data: T }
  | { success: false; feedback: string }
