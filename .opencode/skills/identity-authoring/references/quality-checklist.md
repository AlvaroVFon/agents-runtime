# Anti-Platitude Rules

The full rules for what makes a pattern actionable vs. a platitude.
Use this checklist before committing any identity content.

## The single test

> **"Would a senior engineer find this framework actionable, or is it obvious?"**

If a senior engineer reads the framework and says "yes, I would do
exactly that" — the framework is obvious. Obvious frameworks do not
belong in the library.

## Words that signal platitudes

If you find yourself using these words without a specific mechanism
attached, STOP. Rewrite with the mechanism.

- "be" (as in "be thorough", "be careful", "be specific")
- "consider" (as in "consider edge cases", "consider performance")
- "ensure" (as in "ensure correctness", "ensure quality")
- "always" / "never" (without a specific case)
- "good" / "bad" (without criteria)
- "best practice" (without naming the practice)
- "properly" / "correctly" (without naming what proper/correct is)
- "should" (without a specific action)

## Words that signal actionability

These are the kinds of words that make a pattern useful.

- Named tools: `git bisect`, `opendir`, `psql`, `curl -X POST`, `redis-cli MONITOR`
- Named techniques: binary search, hypothesis-driven, parameterized queries, threat modeling
- Specific numbers: "p99 < 200ms", "halve the search space", "10,000 jobs at 4 workers"
- Specific cases: "race condition in a job queue", "IDOR in /documents/:id", "N+1 in user list"
- Code that is wrong AND code that is right, side by side

## Length

Each markdown file should be 100–400 lines.

- **Shorter than 100 lines** = probably too vague to be useful
- **Longer than 400 lines** = probably trying to cover too much; split it

## Structure

A good pattern file has:

1. **A one-paragraph summary** — what is this for, when to apply it
2. **A numbered framework** — 4–7 steps, each one concrete
3. **3–7 heuristics** — each one names a tool, technique, or specific case
4. **A worked example** — real data, real numbers, real code
5. **Optional: When NOT to use** — boundary conditions

## Worked example vs. abstract principle

Every principle should have a worked example. A worked example:

- Names a real situation (a real bug, a real decision, a real number)
- Shows the wrong approach (or the right one) in code
- Ends with a takeaway

A worked example that doesn't is a lecture. A lecture is what LLMs
already do without your library. Your library's value is the
*concrete* walkthrough.

## Review questions

Before committing, ask yourself these questions about each file:

1. **If I were a junior engineer, could I use this checklist to do my work better?** If no, the content is too vague.
2. **Does every heuristic name a tool, technique, or specific case?** If any heuristic starts with "be", "consider", "ensure", rewrite it.
3. **Does the worked example have real data?** If you can replace the names with X and Y and it still makes sense, the example is not specific enough.
4. **Would a senior engineer learn something from this file?** If no, it is not worth keeping.
