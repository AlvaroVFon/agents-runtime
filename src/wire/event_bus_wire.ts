import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { ConsoleEventSubscriber } from '@adapters/events/subscribers/console_event_subscriber.js'
import { MetricsCollector } from '@adapters/events/subscribers/metrics_collector_subscriber.js'
import { InMemoryMetrics } from '@adapters/metrics/in_memory_metrics.js'
import type { EventStore } from '@core/events/event_store_interface.js'
import type { Logger } from '@core/logger/logger_interface.js'

export class EventBusWire {
  readonly metrics: InMemoryMetrics

  constructor(
    private readonly logger: Logger,
    private readonly eventStore: EventStore,
    private readonly defaultSessionId?: string,
    private readonly sessionsDir?: string,
  ) {
    this.metrics = new InMemoryMetrics()
  }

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
    const options: ConstructorParameters<typeof MetricsCollector>[0] = {
      bus,
      metrics: this.metrics,
      logger: this.logger,
    }
    if (this.defaultSessionId !== undefined) {
      options.sessionId = this.defaultSessionId
    }
    if (this.sessionsDir !== undefined) {
      options.sessionsDir = this.sessionsDir
    }
    new MetricsCollector(options)
  }
}
