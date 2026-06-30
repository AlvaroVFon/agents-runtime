# HistoryWire

**Responsibility**: Creates the conversation history (`JsonlHistory`) and context manager (`SlidingWindowContextManager`) wrapped in a `Context` facade.

**Role in the system**: Runs seventh (last) in the wire sequence. The `Context` is the message window fed to the model on each step. History is persisted to JSONL under the session directory. The event bus is passed to `Context` so context-related events (trim, reset) are emitted for observability.

**Dependencies**: `RuntimePaths` (`@/core/paths/runtime_paths_interface.ts`), `EventBus` (`@/core/events/event_bus_interface.ts`), `JsonlHistory` (`@/adapters/history/jsonl_history.ts`), `Context` (`@/core/context/context.ts`), `SlidingWindowContextManager` (`@/core/context/sliding_window_context_manager.ts`)
