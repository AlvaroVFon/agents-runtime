import { SimpleAgent } from '@/adapters/agents/simple_agent.adapter.js'
import type { Agent } from '@/core/agent/agent.interface.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent.types.js'
import { AGENT_OUTPUT_KIND } from '@/core/agent/agent.types.js'
import { OutputParser } from '@/core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@/core/agent/output_strategies.registry.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { SystemPromptBuilder } from '@/core/agent/system_prompt.builder.js'
import { ToolName } from '@/core/tool/tool.types.js'
import type { ToolRegistry } from '@/core/tool/tool_registry.js'

export class AgentsWire {
  private readonly agents: AgentsRegistry = new AgentsRegistry()
  private readonly outputStrategies = new OutputStrategiesRegistry()
  private readonly outputParser = new OutputParser(this.outputStrategies)

  constructor(
    private readonly tools: ToolRegistry,
    private readonly identityCatalog = '',
  ) {}

  initialize(): Agent[] {
    return this.agents
      .register(
        this.createAgent(AgentName.PLANNER, AgentSystem.PLANNER, AgentDescription.PLANNER, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
          this.tools.get(ToolName.ASSUME_IDENTITY),
          this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
        ]),
      )
      .register(
        this.createAgent(AgentName.BUILDER, AgentSystem.BUILDER, AgentDescription.BUILDER, [
          this.tools.get(ToolName.WRITE_FILE),
          this.tools.get(ToolName.BASH),
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.ASSUME_IDENTITY),
          this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
        ]),
      )
      .register(
        this.createAgent(AgentName.EXPLORER, AgentSystem.EXPLORER, AgentDescription.EXPLORER, [
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.GREP),
          this.tools.get(ToolName.ASSUME_IDENTITY),
          this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
        ]),
      )
      .register(
        this.createAgent(AgentName.GENERAL, AgentSystem.GENERAL, AgentDescription.GENERAL, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.WRITE_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
          this.tools.get(ToolName.BASH),
          this.tools.get(ToolName.ASSUME_IDENTITY),
          this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
        ]),
      )
      .register(
        this.createAgent(AgentName.REVIEWER, AgentSystem.REVIEWER, AgentDescription.REVIEWER, [
          this.tools.get(ToolName.READ_FILE),
          this.tools.get(ToolName.LIST_DIR),
          this.tools.get(ToolName.GREP),
          this.tools.get(ToolName.ASSUME_IDENTITY),
          this.tools.get(ToolName.LOAD_IDENTITY_SECTION),
        ]),
      )
      .getAll()
  }

  private createAgent(
    name: AgentName,
    system: string,
    description: string,
    tools: Agent['tools'],
  ): SimpleAgent {
    const outputKind = AGENT_OUTPUT_KIND[name]
    const systemPrompt = new SystemPromptBuilder()
      .add(10, this.identityCatalog)
      .add(20, this.outputStrategies.get(outputKind)!.formatInstructions())
      .build(system)

    return new SimpleAgent(name, systemPrompt, description, tools, outputKind, this.outputParser)
  }
}
