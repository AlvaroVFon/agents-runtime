import { SimpleAgent } from '@/adapters/agents/simple_agent.js'
import type { Agent } from '@/core/agent/agent.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent_definitions.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import type { Tool } from '@/core/tool/tool.js'

export class AgentsWire {
  private readonly agents: AgentsRegistry = new AgentsRegistry()

  constructor(private readonly tools: Tool[]) {}

  initialize(): Agent[] {
    return this.agents
      .register(
        new SimpleAgent(
          AgentName.PLANNER,
          AgentSystem.PLANNER,
          AgentDescription.PLANNER,
          this.tools,
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.BUILDER,
          AgentSystem.BUILDER,
          AgentDescription.BUILDER,
          this.tools,
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.EXPLORER,
          AgentSystem.EXPLORER,
          AgentDescription.EXPLORER,
          this.tools,
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.GENERAL,
          AgentSystem.GENERAL,
          AgentDescription.GENERAL,
          this.tools,
        ),
      )
      .getAll()
  }
}
