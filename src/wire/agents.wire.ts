import { SimpleAgent } from '@/adapters/agents/simple_agent.adapter.js'
import type { Agent } from '@/core/agent/agent.interface.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent_definitions.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { ToolName } from '@/core/tool/tool_definitions.js'
import type { ToolRegistry } from '@/core/tool/tool_registry.js'

export class AgentsWire {
  private readonly agents: AgentsRegistry = new AgentsRegistry()

  constructor(private readonly tools: ToolRegistry) {}

  initialize(): Agent[] {
    return this.agents
      .register(
        new SimpleAgent(AgentName.PLANNER, AgentSystem.PLANNER, AgentDescription.PLANNER, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
        ]),
      )
      .register(
        new SimpleAgent(AgentName.BUILDER, AgentSystem.BUILDER, AgentDescription.BUILDER, [
          this.tools.get(ToolName.WRITE_FILE),
          this.tools.get(ToolName.BASH),
        ]),
      )
      .register(
        new SimpleAgent(AgentName.EXPLORER, AgentSystem.EXPLORER, AgentDescription.EXPLORER, [
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.GREP),
        ]),
      )
      .register(
        new SimpleAgent(AgentName.GENERAL, AgentSystem.GENERAL, AgentDescription.GENERAL, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.WRITE_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
          this.tools.get(ToolName.BASH),
        ]),
      )
      .register(
        new SimpleAgent(AgentName.REVIEWER, AgentSystem.REVIEWER, AgentDescription.REVIEWER, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
        ]),
      )
      .getAll()
  }
}
