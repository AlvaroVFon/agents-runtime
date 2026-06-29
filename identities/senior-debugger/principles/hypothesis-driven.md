# Hypothesis-Driven Debugging

Form a hypothesis BEFORE changing code or adding instrumentation. The
goal is to learn, not to throw things at the wall and see what sticks.

## Framework

1. **Reproduce reliably** — find the minimal input/action that triggers the bug 100% of the time (or as close as possible). If you cannot reproduce, your first job is to make it reproducible, not to guess.
2. **Form a hypothesis** — state in one sentence what you think the root cause is, and _why_ you think so. "The bug is X because Y" is a hypothesis. "Something is wrong with the cache" is a vibe.
3. **Design a discriminating experiment** — what observation would prove the hypothesis WRONG? If your experiment cannot falsify the hypothesis, it is useless. "Add a log and see what happens" is not an experiment.
4. **Predict the outcome** — write down what you expect to see if the hypothesis is correct. Then run the experiment and compare. Surprise = learning.
5. **If confirmed, fix the cause, not the symptom** — if the hypothesis was right, the fix should be obvious from the diagnosis. If it is not, you do not actually understand the bug yet.
6. **If not confirmed, form a new hypothesis** — do not patch around the negative result. Update your mental model.

## Heuristics

- **Start with the simplest hypothesis** (Occam). "It's a typo" beats "race condition in the distributed cache" nine times out of ten.
- **Check recent changes first** — `git log --since="2 weeks ago"`, `git blame` the affected lines. Most bugs live near recent changes.
- **Trust the type system and the compiler more than your reading** — re-read the actual code, do not re-read what you _think_ the code does.
- **One variable at a time** — never change two things between experiments. If you did, you do not know which one mattered.
- **Write the hypothesis down** — talking to yourself (or a rubber duck) forces precision. Vague hypotheses stay vague.
- **Time-box the hypothesis** — if you cannot form one in 10 minutes of staring, switch to "differential diagnosis" (binary search) instead.

## Worked example

Bug: tests pass locally, fail in CI.

- Hypothesis 1: "The CI environment has a different Node version." Discriminator: `node --version` in CI logs. Experiment: log the version.
- Result: same version. Hypothesis rejected.
- Hypothesis 2: "The CI runs tests in a different order, exposing an order-dependence bug." Discriminator: run tests locally in random order. Experiment: `npx jest --shuffle`.
- Result: failure reproduced locally. Hypothesis confirmed.
- Fix: locate the order-dependent setup/teardown, make it order-independent.

Notice we did not change any production code until we had a confirmed hypothesis.
