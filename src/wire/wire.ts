process.loadEnvFile()
import { Runtime } from '@/core/runtime/runtime.js'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import type { RuntimeConfig } from '@/core/runtime/runtime.interfaces.js'
import type { ConfigService } from '@/core/config/config.interface.js'
import { DefaultConfigService } from '@/adapters/config/config_service.adapter.js'
import { OllamaProvider } from '@/adapters/providers/ollama/provider.adapter.js'
import { ProvidersRegistry } from '@/core/provider/providers.registry.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import { AgentsRegistry } from '@/core/agent/agents.registry.js'
import { OpenAIProvider } from '@/adapters/providers/openai/provider.adapter.js'
import { ProviderId } from '@/core/provider/provider_id.js'
import { SimpleAgent } from '@/adapters/agents/simple_agent.js'
import { Context } from '@/core/context/context.js'
import { SlidingWindowContextManager } from '@/adapters/context/sliding_window_context_manager.js'
import { JsonlHistory } from '@/adapters/history/jsonl_history.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { EventBusAdapter } from '@/adapters/events/event_bus.adapter.js'
import { FileEventStore } from '@/adapters/events/event_store.adapter.js'
import { ConsoleEventSubscriber } from '@/adapters/events/subscribers/console_event.subscriber.js'
import { StatsCollector } from '@/adapters/events/subscribers/stats_collector.subscriber.js'
import { ReadFileTool } from '@/adapters/tools/system/read_file.tool.js'
import { WriteFileTool } from '@/adapters/tools/system/write_file.tool.js'
import { ListDirTool } from '@/adapters/tools/system/list_dir.tool.js'
import { BashTool } from '@/adapters/tools/system/bash.tool.js'
import { AgentDescription, AgentName, AgentSystem } from '@/core/agent/agent_definitions.js'
import { CharDiv4TokenEstimator } from '@/adapters/estimator/char_div4_token_estimator.js'
import { StepLoop } from '@/adapters/loops/step_loop.adapter.js'
import { Ollama } from 'ollama'
import OpenAI from 'openai'

export interface WireConfig {
  configPath?: string
}

export class Wire {
  readonly sessionId: string
  readonly config: ConfigService

  private readonly runtime: Runtime

  constructor(config: WireConfig = {}) {
    this.sessionId = this.generateSessionId()
    this.config = new DefaultConfigService(undefined, config.configPath)

    const sessionDir = this.config.get('sessionsDir')
    const tools = this.registerTools()
    const providers = this.registerProviders()
    const agents = this.registerAgents(tools)
    const { context, history } = this.wireContextAndHistory(sessionDir)
    const eventBus = this.wireEventBus(sessionDir)
    this.wireEventSubscribers(eventBus)
    const runtimeConfig: RuntimeConfig = {
      defaultModelId: this.config.get('defaultModelId'),
      maxIterations: this.config.get('maxIterations'),
    }
    const executionContext = new ExecutionContext(runtimeConfig)

    console.log(`Session: ${this.sessionId}
  config/ → ${this.config.get('sessionsDir')}
  logs/   → ${sessionDir}/logs/
  events/ → ${sessionDir}/events/`)

    this.runtime = new Runtime(
      providers.getAll(),
      agents.getAll(),
      context,
      history,
      eventBus,
      tools.getAll(),
      runtimeConfig,
      executionContext,
    )
  }

  createLoop(): StepLoop {
    return new StepLoop(this.runtime)
  }

  private registerProviders(): ProvidersRegistry {
    const providers = new ProvidersRegistry()
    const tokenEstimator = new CharDiv4TokenEstimator()
    const ollama = new Ollama({ host: this.config.get('ollamaBaseUrl') })
    providers.register(new OllamaProvider(ProviderId.Ollama, ollama, tokenEstimator))
    const apiKey = this.config.get('openaiApiKey')
    if (apiKey) {
      const openaiClient = new OpenAI({
        apiKey,
        baseURL: this.config.get('openaiBaseUrl') || undefined,
      })
      providers.register(new OpenAIProvider(ProviderId.OpenAI, openaiClient, tokenEstimator))
    }
    return providers
  }

  private registerAgents(tools: ToolRegistry): AgentsRegistry {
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

  private wireContextAndHistory(sessionDir: string): { context: Context; history: JsonlHistory } {
    const historyPath = `${sessionDir}/logs/${this.sessionId}.jsonl`
    const consoleLogger = new ConsoleLogger('history')
    const history = new JsonlHistory(consoleLogger, historyPath)
    return { context: new Context(history, new SlidingWindowContextManager()), history }
  }

  private wireEventBus(sessionDir: string): EventBusAdapter {
    const eventsPath = `${sessionDir}/events/${this.sessionId}.jsonl`
    const logger = new ConsoleLogger('eventbus')
    const eventStore = new FileEventStore(eventsPath)
    return new EventBusAdapter({ logger, eventStore })
  }

  private wireEventSubscribers(bus: EventBusAdapter): void {
    new ConsoleEventSubscriber(bus)
    new StatsCollector(bus)
  }

  private generateSessionId(): string {
    const now = new Date()
    const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    const time = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
    const suffix = Math.random().toString(36).slice(2, 5)
    return `${date}_${time}_${suffix}`
  }

  private registerTools(): ToolRegistry {
    const toolRegistry = new ToolRegistry()
    const [read_file, write_file, list_dir, bash] = [
      new ReadFileTool(),
      new WriteFileTool(),
      new ListDirTool(),
      new BashTool(),
    ]
    return toolRegistry.register(read_file).register(write_file).register(list_dir).register(bash)
  }
}
