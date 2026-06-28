import { SlidingWindowContextManager } from '@/adapters/context/sliding_window_context_manager.js'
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
    const sessionDir = this.config.get('sessionsDir')
    const historyPath =
      this.config.get('historyPath') || `${sessionDir}/logs/${this.sessionId}.jsonl`
    const logger = new ConsoleLogger('history')
    const history = new JsonlHistory(logger, historyPath)
    const context = new Context(history, new SlidingWindowContextManager())
    return { context, history }
  }
}
