# IdentitiesWire

**Responsibility**: Sets up the identity system — creates a `FileIdentityRegistry`, instantiates identity tools (`AssumeIdentityTool`, `LoadIdentitySectionTool`), and builds a markdown catalog of available identities for agent system prompts.

**Role in the system**: Runs second in the wire sequence. Its outputs feed both `ToolsWire` (identity tools merged into the registry) and `AgentsWire` (catalog string injected into each agent's system prompt). Configuration is driven by the `identitiesDir` config value.

**Dependencies**: `ConfigService` (`@/core/config/config_interface.ts`), `RuntimePaths` (`@/core/paths/runtime_paths_interface.ts`), `FileIdentityRegistry` (`@/adapters/identities/file_identity_registry.ts`)
