# Threat Modeling

Security is not about adding controls. It is about identifying the
threats that matter and applying the minimum controls that address
them. Threat modeling is the discipline of doing this _before_
writing the code, not after the breach.

## Framework: STRIDE applied to a feature

For each new feature or change, walk through STRIDE:

1. **Spoofing** — can an attacker pretend to be someone else? Authentication, identity, session management.
2. **Tampering** — can an attacker modify data they should not? Input validation, integrity checks, signatures.
3. **Repudiation** — can a legitimate user deny doing something? Audit logs, non-repudiable actions.
4. **Information disclosure** — can an attacker read data they should not? Authorization, encryption, error messages.
5. **Denial of service** — can an attacker make the system unavailable? Rate limiting, resource bounds, isolation.
6. **Elevation of privilege** — can an attacker gain more access than they should? Authorization, sandboxing, principle of least privilege.

For each category, ask:

- What is the attack surface? (Where does this feature touch the system?)
- What is the threat? (Who would attack this, and how?)
- What is the mitigation? (What stops the attack?)
- What is the residual risk? (What does the mitigation not cover?)

## Heuristics

- **Data flow diagrams are mandatory** — draw the boxes (components) and arrows (data flows) for the feature. Without a diagram, you are guessing. With a diagram, gaps are visible.
- **Trust boundaries are where the attacks live** — every time data crosses a boundary (browser → server, service → service, app → database), it is a potential attack vector. Validate at every crossing.
- **The threat model is for the feature, not the system** — the system's threat model is the architect's job. Your job is the feature's threat model. Different scope, different document.
- **The most likely attacker is the authenticated user doing something they should not** — not a random hacker. Authorization bugs are the most common security issue. Check them first.
- **Threats you have not thought of exist** — you do not need to enumerate every threat. You need to identify the _categories_ of threats. STRIDE exists because you cannot enumerate exhaustively.
- **Residual risk is a real number** — "we accept the risk" means "we have decided this is not worth fixing." That is a decision. Document it. Review it.

## Worked example: file upload feature

Feature: users can upload profile pictures.

STRIDE:

- **Spoofing**: an attacker uploads a file claiming to be a JPEG. → Mitigation: validate magic bytes, not just the extension. → Residual: a polyglot file that is valid JPEG and valid PHP.
- **Tampering**: an attacker uploads a file with embedded JavaScript (XSS via uploaded file). → Mitigation: serve from a separate domain, set Content-Disposition: attachment for non-image types. → Residual: a browser that ignores Content-Disposition.
- **Repudiation**: a user uploads illegal content, claims their account was hacked. → Mitigation: log upload events with user ID, IP, timestamp, file hash. → Residual: the user denies the action; logs are the only evidence.
- **Information disclosure**: an attacker uploads a file with a path traversal name (e.g., `../../etc/passwd`). → Mitigation: sanitize filenames, store in a content-addressed storage, never use user-supplied paths. → Residual: a bug in the storage layer.
- **Denial of service**: an attacker uploads a 10GB file. → Mitigation: enforce max file size at multiple layers (client, server, reverse proxy). → Residual: a coordinated attack from many accounts.
- **Elevation of privilege**: an attacker uploads a file that gets served with execute permissions. → Mitigation: serve from a static-only directory, never from a webroot with execute. → Residual: misconfiguration during deploy.

For each: documented threat, mitigation, residual. The "no mitigation" cases are the most important — they are the things you accept.
