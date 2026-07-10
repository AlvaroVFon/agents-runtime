# Identities

**Reasoning profiles that the agent discovers and assumes autonomously.**

Each identity is a directory under `identities/` containing a validated
`identity.json` profile and optional subdirectories of markdown sections.

## Structure

```
identities/
  <identity-name>/
    identity.json         ← profile (name, tagline, description, roleAffinity)
    principles/           ← reasoning frameworks (on-demand)
    anti-patterns/        ← what to avoid (on-demand)
    examples/             ← worked walkthroughs (on-demand)
    references/           ← bibliography (optional)
```

## How it works

1. `IdentitiesWire` scans `identities/` at bootstrap and builds a
   `FileIdentityRegistry`.
2. A catalog of available identities (their taglines and role affinities)
   is injected into every agent's system prompt.
3. When a task matches an identity's domain, the agent calls
   `push_identity` to activate the profile (pushing it onto an identity
   stack), or `load_identity_section` to pull a specific reasoning
   framework. The agent can call `pop_identity` to revert to the
   previous identity or to base reasoning.

The schema is JSON-typed — every `identity.json` is validated at startup
(fail-fast, aggregated errors).

## Seed identities

| Identity            | Role affinity    | Purpose                                             |
| ------------------- | ---------------- | --------------------------------------------------- |
| `senior-debugger`   | builder          | Hypothesis-driven isolation and root cause analysis |
| `system-architect`  | builder, planner | Tradeoff analysis and structural decision-making    |
| `security-reviewer` | reviewer         | Threat modeling and vulnerability assessment        |

## Authoring a new identity

See [`.opencode/skills/identity-authoring/`](../.opencode/skills/identity-authoring/SKILL.md)
for the full workflow, including the 3-line anti-platitude check.

## Component docs

- [`docs/core/identity_registry.md`](../docs/core/identity_registry.md) — port contract
- [`docs/adapters/file_identity_registry.md`](../docs/adapters/file_identity_registry.md) — production adapter
- [`docs/adrs/006-identities.md`](../docs/adrs/006-identities.md) — design rationale and alternatives
