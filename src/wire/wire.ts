import { loadEnvFile } from '@adapters/config/env_loader.js'
import { FilePaths, type FilePathsOptions } from '@adapters/paths/file_paths.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'
import { Runtime } from '@core/runtime/runtime.js'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import type { RuntimeConfig } from '@core/runtime/runtime_interfaces.js'
import type { ConfigService } from '@core/config/config_interface.js'
import type { Config } from '@core/config/config_interface.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import { FileEventStore } from '@adapters/events/event_store.js'
import { StepLoop } from '@core/loop/step_loop.js'
import { PlanBuildReviewLoop } from '@core/loop/plan_build_review_loop.js'
import { ProvidersWire } from '@/wire/providers_wire.js'
import { ToolsWire } from '@/wire/tools_wire.js'
import { AgentsWire } from '@/wire/agents_wire.js'
import { EventBusWire } from '@/wire/event_bus_wire.js'
import { SessionWire } from '@/wire/session_wire.js'
import { HistoryWire } from '@/wire/history_wire.js'
import { IdentitiesWire } from '@/wire/identities_wire.js'
import { DelegateAgentTool } from '@core/tool/delegate_agent_tool.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { RuntimeFactory } from '@core/tool/runtime_factory_interface.js'
import type { Agent } from '@core/agent/agent_interface.js'
import type { Context } from '@core/context/context.js'
import type { History } from '@core/history/history_interface.js'
import type { Provider } from '@core/provider/provider_interface.js'
import type { ToolRegistry } from '@core/tool/tool_registry.js'

export interface WireConfig {
  configPath?: string
  paths?: FilePathsOptions
  overrides?: Partial<Config>
}

/**
 * Composition root for the agent runtime.
 *
 * Wires together all subsystems — providers, tools, agents, event bus,
 * history, sessions, and identities — under a single lifecycle.
 *
 * Implements {@link RuntimeFactory} so it can serve as the factory for
 * {@link DelegateAgentTool} delegation runtimes.
 */
export class Wire implements RuntimeFactory {
  readonly sessionId: string
  readonly config: ConfigService
  readonly paths: RuntimePaths
  readonly eventBus: EventBus
  /** @internal Exposed for agent wiring in advanced scenarios. */
  readonly tools: ToolRegistry

  private readonly runtime: Runtime
  private readonly providers: Provider[]
  private readonly agents: Agent[]
  private readonly context: Context
  private readonly history: History
  private readonly runtimeConfig: RuntimeConfig

  constructor(wireConfig: WireConfig = {}) {
    this.paths = new FilePaths(wireConfig.paths ?? {})

    loadEnvFile(this.paths.envFile)

    this.config = new DefaultConfigService(this.paths, wireConfig.overrides, wireConfig.configPath)

    const { sessionId, sessionDir } = new SessionWire(this.config, this.paths).initialize()
    this.sessionId = sessionId

    const { tools: identityTools, catalog } = new IdentitiesWire(
      this.config,
      this.paths,
    ).initialize()
    const tools = new ToolsWire(identityTools).initialize()
    const providers = new ProvidersWire(this.config).initialize()

    // Register the delegate tool so meta‑agents (classifier, orchestrator)
    // can use it. Worker agents are intentionally excluded — their tool
    // lists are defined in AgentsWire.
    tools.register(new DelegateAgentTool(this))

    const agents = new AgentsWire(tools, catalog).initialize()
    const logger = new ConsoleLogger('eventbus')
    const eventStore = new FileEventStore(`${sessionDir}/events`, this.sessionId)
    const eventBusWire = new EventBusWire(logger, eventStore, this.sessionId, sessionDir)
    this.eventBus = eventBusWire.initialize()
    const { context, history } = new HistoryWire(
      this.sessionId,
      this.paths,
      this.eventBus,
    ).initialize()

    const runtimeConfig: RuntimeConfig = {
      defaultModelId: this.config.get('defaultModelId'),
      maxIterations: this.config.get('maxIterations'),
    }
    const executionContext = new ExecutionContext(runtimeConfig, this.sessionId)

    this.tools = tools
    this.providers = providers
    this.agents = agents
    this.context = context
    this.history = history
    this.runtimeConfig = runtimeConfig

    this.runtime = new Runtime(
      providers,
      agents,
      context,
      history,
      this.eventBus,
      runtimeConfig,
      executionContext,
    )
  }

  createRuntime(extraAgents?: Agent[]): Runtime {
    const allAgents = extraAgents ? [...this.agents, ...extraAgents] : this.agents
    const ctx = new ExecutionContext(this.runtimeConfig, this.sessionId)
    return new Runtime(
      this.providers,
      allAgents,
      this.context,
      this.history,
      this.eventBus,
      this.runtimeConfig,
      ctx,
    )
  }

  createLoop(): StepLoop {
    return new StepLoop(this.runtime)
  }

  createPipelineLoop(): PlanBuildReviewLoop {
    return new PlanBuildReviewLoop(this.runtime, this.eventBus, 3)
  }
}
