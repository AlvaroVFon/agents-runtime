import { SlidingWindowContextManager } from '@core/context/sliding_window_context_manager.js'
import { JsonlHistory } from '@adapters/history/jsonl_history.js'
import type { Logger } from '@core/logger/logger_interface.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import { Context } from '@core/context/context.js'

export interface HistoryContext {
  context: Context
  history: JsonlHistory
}

export class HistoryWire {
  constructor(
    private readonly sessionId: string,
    private readonly paths: RuntimePaths,
    private readonly eventBus: EventBus,
    private readonly logger: Logger,
  ) {}

  initialize(): HistoryContext {
    const history = new JsonlHistory(this.logger, this.paths, this.sessionId)
    const context = new Context(history, new SlidingWindowContextManager(), this.eventBus)
    return { context, history }
  }
}
