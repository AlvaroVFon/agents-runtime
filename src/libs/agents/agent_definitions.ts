export enum AgentDescription {
  PLANNER = 'The planner agent is responsible for creating plans and strategies to achieve goals. It can break down complex tasks into smaller, manageable steps and provide guidance on how to execute them.',
  BUILDER = 'The builder agent is responsible for creating and building solutions to problems. It can take plans and strategies created by the planner agent and turn them into actionable steps, providing guidance on how to execute them.',
  EXPLORER = 'The explorer agent is responsible for exploring and discovering new information. It can investigate unknown areas, gather data, and provide insights based on its findings.',
  GENERAL = 'The general agent is responsible for handling a wide range of tasks. It can assist with various activities, provide information, and support other agents as needed.',
}

export enum AgentName {
  PLANNER = 'planner',
  BUILDER = 'builder',
  EXPLORER = 'explorer',
  GENERAL = 'general',
}
