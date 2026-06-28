# Config

**Responsibility**: Typed global configuration object — model IDs, timeouts, paths, and API keys — with a service interface to read it.

**Role in the system**: System configuration was scattered across hardcoded defaults. `Config` centralizes everything in a single typed interface. `ConfigService` reads from a layered pipeline: built-in defaults → `config.json` → environment variables → constructor overrides. Every component that needs configuration reads it through this service.

**Dependencies**: None
