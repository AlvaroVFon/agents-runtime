process.loadEnvFile()
import { Runtime } from '@/core/runtime/runtime.js'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import type { RuntimeConfig } from '@/core/runtime/runtime.interfaces.js'
import type { ConfigService } from '@/core/config/config.interface.js'
import { DefaultConfigService } from '@/adapters/config/config_service.adapter.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import { FileEventStore } from '@/adapters/events/event_store.adapter.js'
import { StepLoop } from '@/adapters/loops/step_loop.adapter.js'
import { PlanBuildReviewLoop } from '@/adapters/loops/plan_build_review_loop.adapter.js'
import { ProvidersWire } from '@/wire/providers.wire.js'
import { ToolsWire } from '@/wire/tools.wire.js'
import { AgentsWire } from '@/wire/agents.wire.js'
import { EventBusWire } from '@/wire/event_bus.wire.js'
import { SessionWire } from '@/wire/session.wire.js'
import { HistoryWire } from '@/wire/history.wire.js'
import { IdentitiesWire } from '@/wire/identities.wire.js'

export interface WireConfig {
  configPath?: string
}

export class Wire {
  readonly sessionId: string
  readonly config: ConfigService

  private readonly runtime: Runtime

  constructor(wireConfig: WireConfig = {}) {
    this.config = new DefaultConfigService(undefined, wireConfig.configPath)

    const { sessionId, sessionDir } = new SessionWire(this.config).initialize()
    this.sessionId = sessionId

    const { tools: identityTools, catalog } = new IdentitiesWire(this.config).initialize()
    const tools = new ToolsWire(identityTools).initialize()
    const providers = new ProvidersWire(this.config).initialize()
    const agents = new AgentsWire(tools, catalog).initialize()
    const logger = new ConsoleLogger('eventbus')
    const eventStore = new FileEventStore(`${sessionDir}/events/${this.sessionId}.jsonl`)
    const { context, history } = new HistoryWire(this.config, this.sessionId).initialize()
    const eventBusWire = new EventBusWire(logger, eventStore)
    const eventBus = eventBusWire.initialize()

    const runtimeConfig: RuntimeConfig = {
      defaultModelId: this.config.get('defaultModelId'),
      maxIterations: this.config.get('maxIterations'),
    }
    const executionContext = new ExecutionContext(runtimeConfig)

    this.runtime = new Runtime(
      providers,
      agents,
      context,
      history,
      eventBus,
      runtimeConfig,
      executionContext,
    )
  }

  createLoop(): StepLoop {
    return new StepLoop(this.runtime)
  }

  createPipelineLoop(): PlanBuildReviewLoop {
    return new PlanBuildReviewLoop(this.runtime)
  }
}
