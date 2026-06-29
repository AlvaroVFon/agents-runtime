# Binary Search Isolation

When you do not have a strong hypothesis, use binary search to narrow
the search space. You do not need to understand the bug to localize it.

## Framework

1. **Define the search space** — the set of code, time, inputs, or configurations that could be the culprit. Be explicit: "the bug is somewhere in commits between v1.0 and v1.5" or "the bug is somewhere in these 5 services."
2. **Pick the midpoint** — a commit, a line, a service, a request, a test. The midpoint should let you run the failing case in two halves.
3. **Test each half** — run the bug in the first half only, then in the second half only. Exactly one should reproduce.
4. **Recurse** — replace the full search space with the half that reproduces. Go back to step 2.
5. **Stop when the space is one unit** — that unit is the culprit. Then switch back to hypothesis-driven debugging to fix it.

## Heuristics

- **`git bisect` is the canonical tool** for "which commit introduced this?" Use it. Automated bisect with a script that returns 0/1 is even better.
- **Bisect by input, not just by code** — "which user input triggers this?" is often faster than "which function is broken?"
- **Bisect by configuration** — "is it the prod config or the dev config?" Environment-driven bugs are common.
- **Bisect by environment** — "is it the OS, the Node version, the network?" Reproducing on a different machine tells you whether the bug is environmental.
- **When you cannot automate, comment out** — half the code, see if the bug persists. Repeat. Ugly but effective.
- **Do not bisect what you do not understand** — if you cannot predict which half will contain the bug, you are not really bisecting, you are guessing.

## When NOT to use

- **Concurrency bugs** — bisecting by commit rarely works because timing matters. Use hypothesis-driven debugging with timing-specific instrumentation.
- **Bugs with a clear hypothesis** — if you already know what's wrong, bisecting wastes time. Go straight to the fix.
- **Bugs in your mental model** — if the code does what you expected, but the code itself is wrong, no amount of bisection will teach you the right mental model. You have to read the spec.
