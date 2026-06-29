import { EventBusAdapter } from '@/adapters/events/event_bus.adapter.js'
import { ConsoleEventSubscriber } from '@/adapters/events/subscribers/console_event.subscriber.js'
import { StatsCollector } from '@/adapters/events/subscribers/stats_collector.subscriber.js'
import type { EventStore } from '@/core/events/event_store.interface.js'
import type { Logger } from '@/core/logger/logger.interface.js'

export class EventBusWire {
  constructor(
    private readonly logger: Logger,
    private readonly eventStore: EventStore,
  ) {}

  initialize(): EventBusAdapter {
    const bus = new EventBusAdapter({ logger: this.logger, eventStore: this.eventStore })
    this.wireSubscribers(bus)
    return bus
  }

  private wireSubscribers(bus: EventBusAdapter): void {
    new ConsoleEventSubscriber(bus)
    new StatsCollector(bus)
  }
}
