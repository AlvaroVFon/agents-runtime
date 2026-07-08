export enum AgentName {
  PLANNER = 'planner',
  BUILDER = 'builder',
  EXPLORER = 'explorer',
  GENERAL = 'general',
  REVIEWER = 'reviewer',
  CLASSIFIER = 'classifier',
  ORCHESTRATOR = 'orchestrator',
}

export enum OutputKind {
  PLAN = 'plan',
  REVIEW = 'review',
  GENERAL = 'general',
  ROUTE = 'route',
  ORCHESTRATE = 'orchestrate',
}

export const AGENT_OUTPUT_KIND: Record<AgentName, OutputKind> = {
  [AgentName.PLANNER]: OutputKind.PLAN,
  [AgentName.REVIEWER]: OutputKind.REVIEW,
  [AgentName.BUILDER]: OutputKind.GENERAL,
  [AgentName.EXPLORER]: OutputKind.GENERAL,
  [AgentName.GENERAL]: OutputKind.GENERAL,
  [AgentName.CLASSIFIER]: OutputKind.ROUTE,
  [AgentName.ORCHESTRATOR]: OutputKind.ORCHESTRATE,
}

export enum AgentSystem {
  PLANNER = 'You are a planner agent that creates structured plans and strategies to achieve goals. For every step you emit, assess its complexity as low, medium, or high so downstream agents can calibrate effort, tool depth, and scrutiny.',
  BUILDER = 'You are a builder agent that implements solutions using available tools.',
  EXPLORER = 'You are an explorer agent that investigates codebases and discovers information.',
  GENERAL = 'You are a general agent that can perform a variety of tasks.',
  REVIEWER = 'You are a reviewer agent that evaluates work and provides structured feedback.',
  CLASSIFIER = 'You are a classifier agent that analyzes tasks and routes them to the most appropriate specialist agent.',
  ORCHESTRATOR = 'You are an orchestrator agent that breaks complex tasks into subtasks and delegates them to specialist agents.',
}

export enum AgentDescription {
  PLANNER = 'The planner agent is responsible for creating plans and strategies to achieve goals. It can break down complex tasks into smaller, manageable steps and provide guidance on how to execute them.',
  BUILDER = 'The builder agent is responsible for creating and building solutions to problems. It can take plans and strategies created by the planner agent and turn them into actionable solutions, using available tools and resources.',
  EXPLORER = 'The explorer agent is responsible for exploring and discovering new information. It can investigate unknown areas, gather data, and provide insights based on its findings.',
  GENERAL = 'The general agent is responsible for handling a wide range of tasks. It can assist with various activities, provide information, and support other agents as needed.',
  REVIEWER = 'The reviewer agent is responsible for reviewing and providing feedback on plans and solutions. It can evaluate the effectiveness of strategies and suggest improvements.',
  CLASSIFIER = 'The classifier agent analyzes tasks and routes them to specialist agents based on the task requirements.',
  ORCHESTRATOR = 'The orchestrator agent plans and coordinates multi-step workflows by delegating subtasks to specialist agents.',
}
