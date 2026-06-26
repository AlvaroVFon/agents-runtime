import Ollama from 'ollama'
import { Runtime } from '@/core/runtime/runtime.js'
import { OllamaProvider } from '@/libs/providers/ollama/provider.adapter.js'
import { ProvidersRegistry } from '@/core/provider/providers.registry.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { AgentName } from '@/libs/agents/agent_name.js'
import { ProviderId } from '@/libs/providers/provider_id.js'
import { SimpleAgent } from '@/libs/agents/simple_agent.js'
import { Context } from '@/core/context/context.js'
import { SlidingWindowContextManager } from '@/libs/context/sliding_window_context_manager.js'
import { JsonlHistory } from '@/libs/history/jsonl_history.js'
import { JsonlLogger } from '@/libs/logger/adapters/jsonl_logger.adapter.js'
import { InMemoryEventBus } from '@/libs/events/in_memory_event_bus.adapter.js'
import { InMemoryEventStore } from '@/libs/events/event_store.adapter.js'
import { AgentSystem } from '@/libs/agents/agent_system.js'
import { AgentDescription } from '@/libs/agents/agent_description.js'
import { ReadFileTool } from '@/libs/tools/system/read_file.tool.js'
import { WriteFileTool } from '@/libs/tools/system/write_file.tool.js'
import { ListDirTool } from '@/libs/tools/system/list_dir.tool.js'
import { BashTool } from '@/libs/tools/system/bash.tool.js'

export function bootstrap(): Runtime {
  const tools = registerTools()
  const providers = registerProviders()
  const agents = registerAgents(tools)
  const { context, history } = wireContextAndHistory()
  const eventBus = wireEventBus()

  return new Runtime(
    providers.getAll(),
    agents.getAll(),
    context,
    history,
    eventBus,
    tools.getAll(),
    { defaultModelId: 'llama3:latest' },
  )
}

function registerProviders(): ProvidersRegistry {
  const providers = new ProvidersRegistry()
  providers.register(new OllamaProvider(ProviderId.Ollama, Ollama))

  return providers
}

function registerAgents(tools: ToolRegistry): AgentsRegistry {
  const allTools = tools.getAll()
  const agents = new AgentsRegistry()
  agents
    .register(
      new SimpleAgent(AgentName.PLANNER, AgentSystem.PLANNER, AgentDescription.PLANNER, allTools),
    )
    .register(
      new SimpleAgent(AgentName.BUILDER, AgentSystem.BUILDER, AgentDescription.BUILDER, allTools),
    )
    .register(
      new SimpleAgent(
        AgentName.EXPLORER,
        AgentSystem.EXPLORER,
        AgentDescription.EXPLORER,
        allTools,
      ),
    )
    .register(
      new SimpleAgent(AgentName.GENERAL, AgentSystem.GENERAL, AgentDescription.GENERAL, allTools),
    )

  return agents
}

function wireContextAndHistory(): { context: Context; history: JsonlHistory } {
  const logger = new JsonlLogger()
  const contextManager = new SlidingWindowContextManager()
  const history = new JsonlHistory(logger)

  return { context: new Context(history, contextManager), history }
}

function wireEventBus(): InMemoryEventBus {
  const logger = new JsonlLogger()
  const eventStore = new InMemoryEventStore()
  return new InMemoryEventBus({ logger, eventStore })
}

function registerTools(): ToolRegistry {
  const toolRegistry = new ToolRegistry()
  const [read_file, write_file, list_dir, bash] = [
    new ReadFileTool(),
    new WriteFileTool(),
    new ListDirTool(),
    new BashTool(),
  ]

  return toolRegistry.register(read_file).register(write_file).register(list_dir).register(bash)
}
