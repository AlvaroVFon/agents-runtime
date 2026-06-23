import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Tool } from '@/core/tool/tool.js'

export class Runtime {
  constructor(
    public readonly providers: Provider[],
    public readonly agents: Agent[],
    public readonly context: Context,
    public readonly history: History,
    public readonly eventBus: EventBus,
    public readonly tools: Tool[],
  ) {}
}
