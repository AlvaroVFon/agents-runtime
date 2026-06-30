import { SlidingWindowContextManager } from '@core/context/sliding_window_context_manager.js'
import { JsonlHistory } from '@adapters/history/jsonl_history.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import type { ConfigService } from '@core/config/config_interface.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import { Context } from '@core/context/context.js'

export interface HistoryContext {
  context: Context
  history: JsonlHistory
}

export class HistoryWire {
  constructor(
    private readonly config: ConfigService,
    private readonly sessionId: string,
    private readonly paths: RuntimePaths,
    private readonly eventBus?: EventBus,
  ) {}

  initialize(): HistoryContext {
    const logger = new ConsoleLogger('history')
    const history = new JsonlHistory(logger, this.config, this.sessionId, this.paths)
    const context = new Context(history, new SlidingWindowContextManager(), this.eventBus)
    return { context, history }
  }
}
