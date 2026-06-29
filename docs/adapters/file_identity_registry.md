# FileIdentityRegistry

**Responsibility**: Reads identity profiles from a configurable root directory. Validates the `identity.json` schema at load time. Discovers sections by listing subdirectories of an identity directory.

**Role in the system**: The single production adapter for `IdentityRegistry`. Reads from `config.identitiesDir` (env: `IDENTITIES_DIR`, default: `identities`). The directory must contain one subdirectory per identity; each subdirectory must contain `identity.json` (the profile) and may contain subdirectories like `principles`, `anti-patterns`, `examples`, `references`. Subdirectory names are not constrained — any subdirectory of an identity is treated as a section and its `.md` files are concatenated in alphabetical order.

## Design decisions

- **No hot reload** — patterns are read at construction time. A restart is required to pick up new identities. Hot reload adds filesystem watchers and state invalidation that are not justified at this scale.
- **Schema validation is fail-fast** — a malformed `identity.json` (missing fields, wrong types, name that does not match the directory) causes the registry to throw with a clear error message. Bad identities are caught at startup, not at agent runtime.
- **Multiple validation errors are aggregated** — the user sees all problems in a single error message, not one at a time. Iteration is faster.
- **Hidden directories (`.foo`) are skipped** — standard convention for "private/internal" — and they never appear as sections.
- **Section files are sorted by filename** — predictable order, no reliance on filesystem ordering across platforms.

**Dependencies**: `IdentityRegistry`, `IdentityManifest`, `IdentitySection`, `IdentityValidationResult` (`@/core/identities/`)
