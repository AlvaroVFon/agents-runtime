# Estimator

**Responsibility**: Estimates token count for a given text string without calling an LLM.

**Role in the system**: The `TokenEstimator` interface provides a fast, local token count approximation. The `ContextManager` uses it to decide which messages fit in the context window. The default implementation uses a `charCount / 4` heuristic — accurate enough for sliding window decisions.

**Dependencies**: None
