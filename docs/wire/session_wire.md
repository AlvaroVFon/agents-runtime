# SessionWire

**Responsibility**: Generates a timestamp-based `sessionId` (YYYYMMDD-HHmmss) and resolves the effective session directory path.

**Role in the system**: Runs first in the wire sequence. The `sessionId` is stable for the lifetime of the `Wire` and is consumed by every downstream component (history, events, metrics) to correlate all output files under a single session root. Supports config override via `sessionsDir`.

**Dependencies**: `ConfigService` (`@/core/config/config_interface.ts`), `RuntimePaths` (`@/core/paths/runtime_paths_interface.ts`)
