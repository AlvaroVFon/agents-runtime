# Example: Finding an IDOR Vulnerability in a Document Viewer

A worked example showing how to apply trust-boundary thinking to find
a real authorization bug.

## The feature

A document management system. Users can view their own documents.
Admins can view all documents. The URL is `/documents/:id`.

## The code (simplified)

```ts
app.get('/documents/:id', requireAuth, async (req, res) => {
  const doc = await db.documents.findOne({ id: req.params.id })
  if (!doc) return res.status(404).end()
  res.json(doc)
})
```

Looks fine. Authentication is required. But where is the authorization?

## The threat model

User A (regular user) wants to read user B's documents. The system
should prevent this.

Trust boundaries in this request:

1. Browser → server (auth check via `requireAuth` — done)
2. Server → database (query is parameterized — done)
3. **User → document** (is user A allowed to read document X? — NOT done)

The third boundary is the bug. The code only checks that the user is
_authenticated_, not that they are _authorized_ for the specific
document.

## The fix

```ts
app.get('/documents/:id', requireAuth, async (req, res) => {
  const doc = await db.documents.findOne({
    id: req.params.id,
    ownerId: req.user.id, // enforce ownership
  })
  if (!doc) return res.status(404).end() // do not leak existence
  res.json(doc)
})
```

For admin users, the check changes:

```ts
const filter = req.user.isAdmin
  ? { id: req.params.id }
  : { id: req.params.id, ownerId: req.user.id }
const doc = await db.documents.findOne(filter)
```

## What the wrong fix would have looked like

- **"Check in the frontend"** — hide the URL if the user does not own the document. The attacker does not use the frontend.
- **"Check in a middleware"** — `if (!req.user.isAdmin) return res.status(403)`. This blocks non-admins from reading _any_ document, including their own. Wrong.
- **"Check using a separate API call"** — fetch the document metadata first, check ownership, then fetch the content. Two queries, race condition, more complex. The ownership check belongs in the same query.

## Why the bug existed

The code was written incrementally. The original version was for
admins only. When regular users were added, the `requireAuth` check
was added (good) but the ownership check was missed (bug). The code
"worked" because admins could see everything, so the missing check
was not visible in testing.

## The review heuristic

Whenever you see a route that takes a resource ID from the URL,
ask: **"How does the code know the user is allowed to access this
specific resource?"** If the answer is "they are logged in," you
have an IDOR. The answer should involve a check against the
authenticated user's identity and the resource's owner/scope.

This heuristic catches:

- IDOR (Insecure Direct Object Reference)
- horizontal privilege escalation (user A reading user B's data)
- vertical privilege escalation (user reading admin's data)
- tenant isolation bugs (user in tenant A reading tenant B's data)

It does not catch logic bugs (user A is _supposed_ to be able to
read this resource but the implementation is wrong). For that, you
need authorization tests, not just authorization checks.
