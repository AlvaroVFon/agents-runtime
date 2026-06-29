# OutputParser

**Responsibility**: Parse structured JSON output from the LLM, validate fields using the appropriate `OutputStrategy`, and return either parsed data or retry feedback.

**Role in the system**: The `parseOutput()` function (module-level, not a class) extracts JSON from raw model responses (raw JSON or markdown code blocks), validates common fields (`reasoning`), then delegates kind-specific field validation to `OUTPUT_STRATEGIES[kind].validate()`. On failure it returns human-readable feedback that the runtime injects into history for the LLM to self-correct. Used by `Runtime.handleStepResult()`.

**Dependencies**: `OutputKind`, `OutputStrategy`, `AgentOutput`, `ParseResult`
