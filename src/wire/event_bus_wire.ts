import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { ConsoleEventSubscriber } from '@adapters/events/subscribers/console_event_subscriber.js'
import { StatsCollector } from '@adapters/events/subscribers/stats_collector_subscriber.js'
import type { EventStore } from '@core/events/event_store_interface.js'
import type { Logger } from '@core/logger/logger_interface.js'

export class EventBusWire {
  constructor(
    private readonly logger: Logger,
    private readonly eventStore: EventStore,
    private readonly defaultSessionId?: string,
  ) {}

  initialize(): EventBusAdapter {
    const options: ConstructorParameters<typeof EventBusAdapter>[0] = {
      logger: this.logger,
      eventStore: this.eventStore,
    }
    if (this.defaultSessionId !== undefined) {
      options.defaultSessionId = this.defaultSessionId
    }
    const bus = new EventBusAdapter(options)
    this.wireSubscribers(bus)
    return bus
  }

  private wireSubscribers(bus: EventBusAdapter): void {
    new ConsoleEventSubscriber(bus, this.logger)
    new StatsCollector(bus)
  }
}
