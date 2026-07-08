# PushIdentityTool

**Responsibility**: Pushes a reasoning identity profile onto the runtime's
identity stack, or lists available identities when called with no arguments.

**Role in the system**: One of three identity tools (the others being
`PopIdentityTool` and `LoadIdentitySectionTool`). No-arg mode returns the
identity catalog for discovery. With a `name`, it fetches the manifest from
`IdentityRegistry` and pushes an `IdentityStackEntry` onto `IdentityContext`.
The stack is injected into the system prompt on every model call, so the
agent's active identity persists across context window rotations.

## Two modes

- `{ name: "<identity>" }` — loads the manifest, pushes onto the stack,
  returns the profile + available sections
- `{}` (no name) — lists all available identities with taglines (discovery)

## Stack behavior

Multiple identities can be stacked. `PopIdentityTool` pops the top entry
and reverts to the previous one, or to base reasoning if the stack is empty.

**Dependencies**: `Tool`, `ToolParameters`, `ValidationResult` (`@/core/tool/`);
`IdentityRegistry` (`@/core/identities/identity_registry_interface.ts`);
`IdentityContext` (`@/core/identities/identity_context.ts`)
