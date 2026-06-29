import { SimpleAgent } from '@/adapters/agents/simple_agent.adapter.js'
import type { Agent } from '@/core/agent/agent.interface.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent.types.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { ToolName } from '@/core/tool/tool.types.js'
import type { ToolRegistry } from '@/core/tool/tool_registry.js'

export class AgentsWire {
  private readonly agents: AgentsRegistry = new AgentsRegistry()

  constructor(
    private readonly tools: ToolRegistry,
    private readonly identityCatalog = '',
  ) {}

  initialize(): Agent[] {
    return this.agents
      .register(
        new SimpleAgent(
          AgentName.PLANNER,
          AgentSystem.PLANNER + this.identityCatalog,
          AgentDescription.PLANNER,
          [
            this.tools.get(ToolName.READ_FILE),
            this.tools.get(ToolName.LIST_DIR),
            this.tools.get(ToolName.GREP),
            this.tools.get(ToolName.ASSUME_IDENTITY),
            this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
          ],
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.BUILDER,
          AgentSystem.BUILDER + this.identityCatalog,
          AgentDescription.BUILDER,
          [
            this.tools.get(ToolName.WRITE_FILE),
            this.tools.get(ToolName.BASH),
            this.tools.get(ToolName.READ_FILE),
            this.tools.get(ToolName.ASSUME_IDENTITY),
            this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
          ],
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.EXPLORER,
          AgentSystem.EXPLORER + this.identityCatalog,
          AgentDescription.EXPLORER,
          [
            this.tools.get(ToolName.LIST_DIR),
            this.tools.get(ToolName.READ_FILE),
            this.tools.get(ToolName.GREP),
            this.tools.get(ToolName.ASSUME_IDENTITY),
            this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
          ],
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.GENERAL,
          AgentSystem.GENERAL + this.identityCatalog,
          AgentDescription.GENERAL,
          [
            this.tools.get(ToolName.READ_FILE),
            this.tools.get(ToolName.WRITE_FILE),
            this.tools.get(ToolName.LIST_DIR),
            this.tools.get(ToolName.GREP),
            this.tools.get(ToolName.BASH),
            this.tools.get(ToolName.ASSUME_IDENTITY),
            this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
          ],
        ),
      )
      .register(
        new SimpleAgent(
          AgentName.REVIEWER,
          AgentSystem.REVIEWER + this.identityCatalog,
          AgentDescription.REVIEWER,
          [
            this.tools.get(ToolName.READ_FILE),
            this.tools.get(ToolName.LIST_DIR),
            this.tools.get(ToolName.GREP),
            this.tools.get(ToolName.ASSUME_IDENTITY),
            this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
          ],
        ),
      )
      .getAll()
  }
}
