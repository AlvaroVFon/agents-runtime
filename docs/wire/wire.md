# Wire

**Responsibility**: Top-level composition root that instantiates every subsystem wire (session, identities, tools, providers, agents, event bus, history) and assembles the complete `Runtime`.

**Role in the system**: `Wire` is the single entry point for production use. Its constructor runs every sub-wire in dependency order and threads their outputs into the `Runtime` constructor. Exposes `createLoop()` (basic step loop) and `createPipelineLoop()` (plan-build-review pipeline with 3 iterations). The `sessionId`, `config`, `paths`, and `eventBus` are public readonly fields for external consumers.

**Dependencies**: `SessionWire`, `IdentitiesWire`, `ToolsWire`, `ProvidersWire`, `AgentsWire`, `EventBusWire`, `HistoryWire`, `Runtime`, `ExecutionContext`, `FilePaths`, `DefaultConfigService`, `ConsoleLogger`, `FileEventStore`
