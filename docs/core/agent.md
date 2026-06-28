# Agent

**Responsibility**: Contract for a named agent that combines a system prompt, tool list, and model to execute conversation turns.

**Role in the system**: Agents encapsulate the "who" — the persona and capabilities the LLM should adopt. Each agent has a name, description, and system prompt defined as enums (`AgentName`, `AgentSystem`, `AgentDescription`). The `Agent` interface runs `execute(messages, model)` and returns a `ModelResponse`. `AgentsRegistry` holds all agents by name; the Runtime picks one per run.

**Dependencies**: `Model`, `ModelResponse`, `Message`, `Tool`
