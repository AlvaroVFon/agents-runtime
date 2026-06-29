# AssumeIdentityTool

**Responsibility**: Loads a reasoning identity profile for the agent to operate under, or lists available identities when called with no arguments.

**Role in the system**: One of two identity tools (the other being `LoadIdentitySectionTool`). Called once at the start of a session when the task matches an identity's `roleAffinity`. Returns the identity manifest (name, tagline, description, role affinity) plus a catalog of available sections. The agent reads the manifest and internalizes the role-specific reasoning posture for the rest of the session.

## Two modes

The tool has a single `name` parameter that controls behavior:

- `{ name: "<identity>" }` — loads that identity, returns the profile + sections catalog
- `{}` (no name) — lists all available identities with their taglines (discovery mode)

The schema marks `name` as optional. The tool's description explains both modes.

## Output format

The profile mode returns a markdown document with the identity's name, tagline, description, role affinity, and a list of available sections. Each section name corresponds to a subdirectory the agent can load via `load_identity_section`.

**Dependencies**: `Tool`, `ToolParameters`, `ValidationResult` (`@/core/tool/`); `IdentityRegistry` (`@/core/identities/identity_registry.interface.js`)
