---
name: eventbus-pattern
description: Use when creating, modifying, or reviewing EventBus usage. Covers EventBus interface, InMemoryEventBus adapter, EventStore, middleware, EventHandlerRegistry, and event types.
---

# EventBus Pattern

## Architecture

```
src/core/events/
  event_bus.interface.ts      # EventBus + Disposable interfaces
  event_store.interface.ts    # EventStore interface + EVENT_STORE_DEFAULT_MAX
  types.ts                    # EventType enum, Event<T>, EventMetadata, EventPayloads,
                              # EventHandler, EventMiddleware, EventStore interface

src/adapters/events/
  in_memory_event_bus.adapter.ts   # InMemoryEventBus (EventEmitter wrapper)
  event_store.adapter.ts           # InMemoryEventStore (circular buffer)
  event_handler_registry.ts        # EventHandlerRegistry (fluent handler grouping)

tests/adapters/events/
  in_memory_event_bus.adapter.test.ts
  event_store.adapter.test.ts
  event_handler_registry.test.ts
```

## Adding a new event type

1. Add enum value to `EventType` in `src/core/events/types.ts`
2. Add typed payload to `EventPayloads` in the same file — use `Record<string, never>` for events without payload
3. Handlers subscribe via `EventHandlerRegistry` in the consuming module

```ts
// Example: adding model:stream:chunk event
EventType.MODEL_STREAM_CHUNK = 'model:stream:chunk'

EventPayloads: {
  [EventType.MODEL_STREAM_CHUNK]: { modelId: string; chunk: string }
}
```

## Rules

### emit() is fire-and-forget

- Returns `void`. Never await handlers.
- Async handlers are caught internally via `.catch()` to avoid unhandled rejections.
- If blocking on handlers is needed, use middleware instead.

### Subscribe always returns Disposable

- `on()`, `once()`, `use()` all return `Disposable` with `[Symbol.dispose](): void`
- Use `using` for automatic cleanup on scope exit:

```ts
function run() {
  using _sub = bus.on(EventType.MODEL_RESPONSE, handler)
  // handler is active
  doWork()
} // auto-cleanup on scope exit
```

- Manual cleanup: call `disposable[Symbol.dispose]()`

### Middleware

- Synchronous: `(event: Event, next: () => void) => void`
- Call `next()` to continue propagation to the next middleware and handlers
- Omit `next()` to stop propagation entirely (event will not reach handlers or EventStore)
- Middleware can mutate event in-place for performance
- Multiple middlewares execute in registration order

### Logger is required

- `InMemoryEventBusOptions.logger: Logger` — always required at compile time
- If there is no logger to inject, the application must create one
- Errors from async handlers are logged via this logger

### EventStore

- Optional circular buffer, injected via constructor
- Default size: `EVENT_STORE_DEFAULT_MAX` (1000)
- Receives events after middleware runs, before handlers
- Access via `bus.getStore()` — returns `undefined` if not configured

### Typing

- Events are generic: `Event<T extends EventType>`
- Payload is typed via `EventPayloads[T]` index access
- For events without payload: set payload to `Record<string, never>`

## EventHandlerRegistry usage

Group handlers per module and attach/detach in bulk:

```ts
import { EventHandlerRegistry } from '@/adapters/events/event_handler_registry.js'

const myHandlers = new EventHandlerRegistry()
  .on(EventType.MODEL_REQUEST, handleRequest)
  .on(EventType.MODEL_RESPONSE, handleResponse)
  .on(EventType.TOOL_START, [handleToolStart, logTool])

// Attach all at once — returns Disposable for the group
using _handlers = myHandlers.attach(bus)

// On scope exit, all handlers are unsubscribed
```
