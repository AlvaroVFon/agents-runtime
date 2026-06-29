import type { Agent } from '@/core/agent/agent.interface.js'

export class AgentsRegistry {
  private agents: Map<string, Agent> = new Map()

  register(agent: Agent): AgentsRegistry {
    this.agents.set(agent.name, agent)
    return this
  }

  get(name: string): Agent | undefined {
    return this.agents.get(name)
  }

  getAll(): Agent[] {
    return Array.from(this.agents.values())
  }
}
