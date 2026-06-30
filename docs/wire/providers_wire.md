# ProvidersWire

**Responsibility**: Instantiates and registers all LLM providers (Ollama and OpenAI) into a `ProvidersRegistry`.

**Role in the system**: Runs fourth in the wire sequence. Reads API keys, base URLs, and model config from `ConfigService`. Each provider wraps its official SDK client (`ollama` npm package, `openai` npm package). Uses `CharDiv4TokenEstimator` as the default token estimator.

**Dependencies**: `ConfigService` (`@/core/config/config_interface.ts`), `TokenEstimator` (`@/core/estimator/token_estimator_interface.ts`), `ProvidersRegistry` (`@/core/provider/providers_registry.ts`), `OllamaProvider` (`@adapters/providers/ollama/provider.ts`), `OpenAIProvider` (`@adapters/providers/openai/provider.ts`)
