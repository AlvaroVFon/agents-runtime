import { loadEnvFile } from '@adapters/config/env_loader.js'
import { FilePaths, type FilePathsOptions } from '@adapters/paths/file_paths.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'
import { Runtime } from '@core/runtime/runtime.js'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import type { RuntimeConfig } from '@core/runtime/runtime_interfaces.js'
import type { ConfigService } from '@core/config/config_interface.js'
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
import type { EventBus } from '@core/events/event_bus_interface.js'

export interface WireConfig {
  configPath?: string
  paths?: FilePathsOptions
}

export class Wire {
  readonly sessionId: string
  readonly config: ConfigService
  readonly paths: RuntimePaths
  readonly eventBus: EventBus

  private readonly runtime: Runtime

  constructor(wireConfig: WireConfig = {}) {
    this.paths = new FilePaths(wireConfig.paths ?? {})

    loadEnvFile(this.paths.envFile)

    this.config = new DefaultConfigService(this.paths, undefined, wireConfig.configPath)

    const { sessionId, sessionDir } = new SessionWire(this.config, this.paths).initialize()
    this.sessionId = sessionId

    const {
      tools: identityTools,
      catalog,
      identityContext,
    } = new IdentitiesWire(this.config, this.paths).initialize()
    const tools = new ToolsWire(identityTools).initialize()
    const providers = new ProvidersWire(this.config).initialize()
    const agents = new AgentsWire(tools, catalog, identityContext).initialize()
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

  createLoop(): StepLoop {
    return new StepLoop(this.runtime)
  }

  createPipelineLoop(): PlanBuildReviewLoop {
    return new PlanBuildReviewLoop(this.runtime, this.eventBus, 3)
  }
}
