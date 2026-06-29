import { SlidingWindowContextManager } from '@/adapters/context/sliding_window_context_manager.adapter.js'
import { JsonlHistory } from '@/adapters/history/jsonl_history.js'
import { ConsoleLogger } from '@/adapters/logger/adapters/console_logger.adapter.js'
import type { ConfigService } from '@/core/config/config.interface.js'
import { Context } from '@/core/context/context.js'

export interface HistoryContext {
  context: Context
  history: JsonlHistory
}

export class HistoryWire {
  constructor(
    private readonly config: ConfigService,
    private readonly sessionId: string,
  ) {}

  initialize(): HistoryContext {
    const logger = new ConsoleLogger('history')
    const history = new JsonlHistory(logger, this.config, this.sessionId)
    const context = new Context(history, new SlidingWindowContextManager())
    return { context, history }
  }
}
