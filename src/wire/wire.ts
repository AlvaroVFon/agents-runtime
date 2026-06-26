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

export function bootstrap(): Runtime {
  const providers = registerProviders()
  const agents = registerAgents()
  const { context, history } = wireContextAndHistory()
  const eventBus = wireEventBus()

  return new Runtime(providers.getAll(), agents.getAll(), context, history, eventBus, { defaultModelId: 'llama3:latest' })
}

function registerProviders(): ProvidersRegistry {
  const providers = new ProvidersRegistry()
  providers.register(new OllamaProvider(ProviderId.Ollama, Ollama, new ToolRegistry()))

  return providers
}

function registerAgents(): AgentsRegistry {
  const agents = new AgentsRegistry()
  agents
    .register(
      new SimpleAgent(
        AgentName.PLANNER,
        'You are a planner agent that can create plans and strategies to achieve goals.',
        'The planner agent is responsible for creating plans and strategies to achieve goals. It can break down complex tasks into smaller, manageable steps and provide guidance on how to execute them.',
        [],
      ),
    )
    .register(
      new SimpleAgent(
        AgentName.BUILDER,
        'You are a builder agent that can create and build solutions to problems.',
        'The builder agent is responsible for creating and building solutions to problems. It can take plans and strategies created by the planner agent and turn them into actionable steps, providing guidance on how to execute them.',
        [],
      ),
    )
    .register(
      new SimpleAgent(
        AgentName.EXPLORER,
        'You are an explorer agent that can explore and discover new information.',
        'The explorer agent is responsible for exploring and discovering new information. It can investigate unknown areas, gather data, and provide insights based on its findings.',
        [],
      ),
    )
    .register(
      new SimpleAgent(
        AgentName.GENERAL,
        'You are a general agent that can perform a variety of tasks.',
        'The general agent is responsible for handling a wide range of tasks. It can assist with various activities, provide information, and support other agents as needed.',
        [],
      ),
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
