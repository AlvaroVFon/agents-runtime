# AgentsWire

**Responsibility**: Creates and registers all five agents (PLANNER, BUILDER, EXPLORER, GENERAL, REVIEWER), each with role-specific tools, system prompts, and output strategies.

**Role in the system**: Runs fifth in the wire sequence. Consumes `ToolRegistry` from `ToolsWire` and identity catalog from `IdentitiesWire`. Each agent is assigned a distinct tool set and output kind. System prompts are assembled via `SystemPromptBuilder`, injecting the identity catalog and output strategy format instructions.

**Dependencies**: `ToolRegistry` (`@/core/tool/tool_registry.ts`), `SimpleAgent` (`@/core/agent/simple_agent.ts`), `AgentsRegistry` (`@/core/agent/agents_registry.ts`), `SystemPromptBuilder` (`@/core/agent/system_prompt.builder.ts`), `OutputStrategiesRegistry` (`@/core/agent/output_strategies_registry.ts`), `OutputParser` (`@/core/agent/output_parser.ts`)
