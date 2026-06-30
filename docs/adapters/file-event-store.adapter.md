# FileEventStore

**Responsibility**: Implements `EventStore` with an in-memory buffer for synchronous queries and a write stream to JSONL for persistence.

**Role in the system**: Unifies two concerns that were previously separate — `InMemoryEventStore` (buffer) and `EventPersistenceSubscriber` (file writer). `push()` writes to both memory and disk: the buffer serves `getAll()` and `getByType()` synchronously, the stream persists every event to `sessions/events/<sessionId>.jsonl` (under the single `sessionsDir` root).

**Dependencies**: `Event` + `EventType` (`@/core/events/types.js`), `EventStore` (`@/core/events/event_store.interface.js`)
