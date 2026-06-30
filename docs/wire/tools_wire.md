# ToolsWire

**Responsibility**: Registers all system-level tools (Bash, ReadFile, WriteFile, ListDir, Grep) and merges identity tools into a single `ToolRegistry`.

**Role in the system**: Runs third in the wire sequence. Produces the `ToolRegistry` consumed by `AgentsWire` to assign tool sets per agent role. Identity tools from `IdentitiesWire` are injected at construction time and registered last.

**Dependencies**: `ToolRegistry` (`@/core/tool/tool_registry.ts`), system tool adapters (`@adapters/tools/system/`)
