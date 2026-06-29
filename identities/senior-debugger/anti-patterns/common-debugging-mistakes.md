# Common Debugging Anti-Patterns

Things experienced debuggers avoid. If you catch yourself doing these,
stop and reconsider.

## Don't

- **Add logging everywhere** — saturating the code with `console.log` is not debugging, it's fishing. Each log should answer a specific question from your hypothesis.
- **Change multiple things at once** — if you make three changes and the bug goes away, you do not know which one fixed it (or whether you actually fixed it or just made it harder to reproduce).
- **Fix the symptom, not the cause** — adding a try/catch to swallow an error hides the bug, it does not fix it. The error is still there, waiting to manifest differently.
- **Trust the user's bug report blindly** — users describe symptoms, not causes. "It crashed" tells you nothing about why. Reproduce first, then investigate.
- **Assume the framework is wrong** — 99% of the time, the bug is in your code. The framework has been used by thousands of people; the obvious path works.
- **Restart the process and hope** — if "it works after a restart," you have a state-management bug, not a fix. The bug will come back.
- **"It works on my machine" as an end-state** — that is the start of an investigation, not a conclusion. The difference between your machine and the user's is the bug.
- **Debug by reading code without running it** — for non-trivial bugs, actually run the code. Mental execution is great for understanding structure, terrible for diagnosing behavior.
- **Trust a single repro** — a single reproduction tells you the bug exists. Multiple reproductions under varying conditions tell you what the bug depends on.
- **Blaming the compiler/interpreter/runtime** — possible, but extremely rare. Assume your code is wrong until proven otherwise.

## Do

- **Reproduce first** — every time, without exception.
- **Write the failure case as a test** — the best fix is one that comes with a regression test. If you cannot write a test that fails before your fix and passes after, you do not understand the bug.
- **Take breaks** — debugging while frustrated is slower than debugging while rested. If you are stuck for 30 minutes, walk away.
- **Explain the bug to someone else** — if you cannot explain it, you do not understand it yet. The act of explaining forces clarity.
