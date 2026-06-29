# OutputStrategy

**Responsibility**: Contract that each output kind implements to provide kind-specific field validation and format instructions for the system prompt.

**Role in the system**: Each `OutputKind` (PLAN, REVIEW, GENERAL) has a concrete `OutputStrategy` that owns its validation rules and JSON format template. The registry `OUTPUT_STRATEGIES: Record<OutputKind, OutputStrategy>` is the single extensibility point for adding new output types — only one switchboard to update instead of scattered switches. Used by `OutputParser.parseOutput()` for validation and by `AgentsWire` for system prompt composition.

**Dependencies**: `OutputKind`
