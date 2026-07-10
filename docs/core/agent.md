# Agent

**Responsibility**: Contract for a named agent that combines a system prompt, tool list, and model to execute conversation turns.

**Role in the system**: Agents encapsulate the "who" — the persona and capabilities the LLM should adopt. Each agent has a name, description, and system prompt defined as enums (`AgentName`, `AgentSystem`, `AgentDescription`). The `Agent` interface runs `execute(messages, model)` and returns a `ModelResponse`. Every agent carries a mandatory `outputKind: OutputKind` that determines the expected JSON output format — there are no unstructured agents. `OutputKind` lives alongside `AgentName` in `agent.types.ts`, and the mapping from agent name to output kind is defined in `AGENT_OUTPUT_KIND`. `AgentsRegistry` holds all agents by name; the Runtime picks one per run.

`SimpleAgent` receives an `IdentityContext` instance at construction time. On every `execute()` call, if the identity stack is non-empty, `SimpleAgent` prepends a formatted identity block (`## Active Identities`) before the base system prompt. This gives agents dynamic awareness of the active reasoning identity without baking it into the static system prompt.

**Dependencies**: `Model`, `ModelResponse`, `Message`, `Tool`, `OutputKind`, `IdentityContext`
