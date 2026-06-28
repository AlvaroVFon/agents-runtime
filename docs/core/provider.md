# Provider

**Responsibility**: Abstraction over an LLM service (Ollama, OpenAI) that can instantiate models, list available models, and report health.

**Role in the system**: Providers wrap SDK clients and expose a uniform `Provider` interface. The Runtime iterates over registered providers to resolve a model by ID — the first provider that can serve it wins. `ProvidersRegistry` holds all registered providers. This allows the system to support multiple backends transparently.

**Dependencies**: `Model`, `ModelInfo`, `ProviderHealth`, `Tool`
