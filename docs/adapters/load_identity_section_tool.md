# LoadIdentitySectionTool

**Responsibility**: Loads a specific section of an identity (e.g. `principles`, `anti-patterns`, `examples`) and returns its markdown content concatenated.

**Role in the system**: Companion to `AssumeIdentityTool`. After the agent assumes an identity, it can call this tool on-demand to read the reasoning frameworks, anti-patterns, or worked examples for the specific sub-problem it is facing. Sections are loaded individually so the agent only pays the token cost of what it actually consults.

## Behavior

Args: `{ name: string, section: string }`, both required. The tool reads `identities/<name>/<section>/*.md`, concatenates the files (sorted alphabetically) with each file's name as a markdown header (`## `), and returns the result. Sections are directories the identity's author defined — there is no fixed schema for section names.

Empty sections return a clear "(empty — no markdown files in this section)" message. Missing sections return an error. The agent discovers what is available via `push_identity` (no-arg catalog mode) first, then loads what it needs.

**Dependencies**: `Tool`, `ToolParameters`, `ValidationResult` (`@/core/tool/`); `IdentityRegistry` (`@/core/identities/identity_registry.interface.js`)
