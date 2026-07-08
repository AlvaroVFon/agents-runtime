# IdentityRegistry

**Responsibility**: Async contract for accessing reasoning identity profiles — list, get, list sections, get section.

**Role in the system**: Backed by `FileIdentityRegistry` in production. The identity tools (`push_identity`, `pop_identity`, `load_identity_section`) depend on this interface, not on the file adapter directly — adapters in `src/core/` are zero-dep contracts. The wire layer (`IdentitiesWire`) constructs the file adapter and injects it.

**Dependencies**: `IdentityManifest`, `IdentitySection`, `IdentityRole`, `IdentitySectionFile` (`@/core/identities/identity.types.js`)
