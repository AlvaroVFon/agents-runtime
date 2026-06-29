# Trust Boundaries

A trust boundary is where data moves between components that have
different levels of trust. At every boundary, data must be validated.
Forgetting a boundary is the most common source of security bugs.

## Where trust boundaries exist

- **Browser → server** — the browser is untrusted. Every input from the browser is suspect.
- **Public API → internal service** — the public API may be called by anyone, including attackers. Internal services are trusted only by other internal services.
- **User input → database** — the user input becomes part of a query. SQL injection happens here.
- **User input → HTML output** — the user input becomes part of a page. XSS happens here.
- **One user → another user** — when user A's data is shown to user B, you have an authorization boundary. IDOR (Insecure Direct Object Reference) bugs happen here.
- **Application → operating system** — `os.system`, `exec`, shell commands. Command injection happens here.
- **Application → file system** — paths from user input. Path traversal happens here.
- **Service A → service B** — even within your system, services may have different trust levels. A compromised service A can attack service B.
- **Production → production-after-deploy** — a configuration change in production is a trust boundary. The change should be reviewed.

## How to enforce

For each boundary, you need:

1. **Validation** — input matches the expected schema, range, type, format. Reject everything else.
2. **Sanitization** — for fields that flow into dangerous contexts (HTML, SQL, shell), sanitize. Encode. Use parameterized queries. Never concatenate.
3. **Authorization** — the caller is allowed to do this. Check _every_ request, not just the first one.
4. **Logging** — what crossed the boundary, by whom, when. Logs are your audit trail.
5. **Rate limiting** — the caller cannot exceed a reasonable rate. Prevents brute force, scraping, DoS.

## Heuristics

- **The boundary is the attack surface** — code that does not cross a boundary is much less risky than code that does. Reduce the number of boundaries.
- **Validate on the trusted side, not the untrusted side** — do not trust the browser to validate. The browser's job is to _help_ the user, not to enforce security. The server's job is to enforce.
- **Default deny** — if a user has not been explicitly granted access, they do not have access. "Default allow" is how breaches happen.
- **The most dangerous boundary is the one you forgot** — you will not enumerate every boundary perfectly. The discipline is to look for the ones you missed: hidden APIs, indirect calls, async events, internal tools.
- **Authorization is per-request, not per-session** — a user being logged in does not mean they can do everything. Each request must be authorized against the specific resource and action.
- **Output encoding depends on the context** — HTML encoding is different from JavaScript encoding is different from URL encoding. Encode for the destination, not for the source.

## Common "forgot a boundary" bugs

- **Internal admin endpoint exposed** — the admin panel was on `/admin`, which was on the same origin as the public site. No authentication was added because "it's an internal tool."
- **API used by the frontend also accessible directly** — the React app called `/api/users/123`. An attacker can call `/api/users/123` directly. The auth check is in the React app, not the server.
- **Server-side rendering of user input** — the React component renders `dangerouslySetInnerHTML={{__html: userInput}}`. The browser is not the only consumer; search engine crawlers, RSS readers, etc. also see this.
- **Webhook that trusts the sender** — a webhook from a payment provider hits your endpoint. You trust the payload. But anyone can POST to your endpoint. Verify the signature.
- **Background job with elevated privileges** — a job runs with admin credentials to clean up data. If the job is triggered by user input (e.g., "delete my account"), the user can inject things the job will execute.
