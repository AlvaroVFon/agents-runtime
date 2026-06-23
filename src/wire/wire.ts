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

export function bootstrap(): Runtime {
  const providers = registerProviders()
  const agents = registerAgents()
  const { context, history } = wireContextAndHistory()
  const eventBus = wireEventBus()

  return new Runtime(providers.getAll(), agents.getAll(), context, history, eventBus)
}

function registerProviders(): ProvidersRegistry {
  const providers = new ProvidersRegistry()
  providers.register(new OllamaProvider(ProviderId.Ollama, Ollama, new ToolRegistry()))

  return providers
}

function registerAgents(): AgentsRegistry {
  const agents = new AgentsRegistry()
  agents
    .register(new SimpleAgent(AgentName.PLANNER, AgentSystem.PLANNER, AgentDescription.PLANNER, []))
    .register(new SimpleAgent(AgentName.BUILDER, AgentSystem.BUILDER, AgentDescription.BUILDER, []))
    .register(
      new SimpleAgent(AgentName.EXPLORER, AgentSystem.EXPLORER, AgentDescription.EXPLORER, []),
    )
    .register(new SimpleAgent(AgentName.GENERAL, AgentSystem.GENERAL, AgentDescription.GENERAL, []))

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
