# RuntimePaths

**Responsibility**: Port that separates two spatial concerns — where the package lives (`runtimeHome`, `configPath`, `identitiesDir`, `sessionsDir`, `logsDir`, `envFile`) and what the agent explores (`projectTarget`).

**Role in the system**: Before this port, every filesystem lookup went through `process.cwd()`, which meant the runtime could not tell "the package" apart from "the project the user is inspecting" and silently contaminated the latter. `RuntimePaths` makes that distinction explicit: identities, config, and logs are anchored to the package, while the agent's exploration target is anchored to the cwd. The `Wire` is the composition root that owns one `RuntimePaths` instance and propagates it to every wire that needs filesystem access.

**Dependencies**: None
