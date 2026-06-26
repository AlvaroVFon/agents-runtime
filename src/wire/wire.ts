import { randomUUID } from 'node:crypto'
import Ollama from 'ollama'
import { Runtime } from '@/core/runtime/runtime.js'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import { OllamaProvider } from '@/adapters/providers/ollama/provider.adapter.js'
import { ProvidersRegistry } from '@/core/provider/providers.registry.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { ProviderId } from '@/core/provider/provider_id.js'
import { SimpleAgent } from '@/adapters/agents/simple_agent.js'
import { Context } from '@/core/context/context.js'
import { SlidingWindowContextManager } from '@/adapters/context/sliding_window_context_manager.js'
import { JsonlHistory } from '@/adapters/history/jsonl_history.js'
import { JsonlLogger } from '@/adapters/logger/adapters/jsonl_logger.adapter.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { InMemoryEventBus } from '@/adapters/events/in_memory_event_bus.adapter.js'
import { InMemoryEventStore } from '@/adapters/events/event_store.adapter.js'
import { InMemoryStateStore } from '@/adapters/state/in_memory_store.js'

import { ReadFileTool } from '@/adapters/tools/system/read_file.tool.js'
import { WriteFileTool } from '@/adapters/tools/system/write_file.tool.js'
import { ListDirTool } from '@/adapters/tools/system/list_dir.tool.js'
import { BashTool } from '@/adapters/tools/system/bash.tool.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent_definitions.js'
import { StepLoop } from '@/adapters/loops/step_loop.adapter.js'

const SESSIONS_DIR = 'sessions'

export function bootstrap(): Runtime {
  const sessionId = randomUUID()
  const tools = registerTools()
  const providers = registerProviders()
  const agents = registerAgents(tools)
  const { context, history } = wireContextAndHistory(sessionId)
  const eventBus = wireEventBus(sessionId)
  const config = { defaultModelId: 'llama3:latest', maxIterations: 3 }
  const stateStore = new InMemoryStateStore()
  const executionContext = new ExecutionContext(config)

  console.log(`Session: ${sessionId}`)

  return new Runtime(
    providers.getAll(),
    agents.getAll(),
    context,
    history,
    eventBus,
    tools.getAll(),
    config,
    stateStore,
    executionContext,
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

function wireContextAndHistory(sessionId: string): { context: Context; history: JsonlHistory } {
  const historyPath = `${SESSIONS_DIR}/${sessionId}_history.jsonl`
  const consoleLogger = new ConsoleLogger('history')
  const history = new JsonlHistory(consoleLogger, historyPath)

  return { context: new Context(history, new SlidingWindowContextManager()), history }
}

function wireEventBus(sessionId: string): InMemoryEventBus {
  const eventsPath = `${SESSIONS_DIR}/${sessionId}_events.jsonl`
  const logger = new JsonlLogger({ filePath: eventsPath })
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

export function createLoop(): StepLoop {
  return new StepLoop(bootstrap())
}
