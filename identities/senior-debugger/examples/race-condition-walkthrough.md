# Example: Debugging a Race Condition in a Job Queue

A real-world walkthrough showing how to apply the frameworks above.

## The symptom

A job queue occasionally processes a job twice. Repro rate: ~1 in 200 jobs.
No pattern in job type, time of day, or worker ID. Only happens in
production with concurrent workers.

## Step 1: Reproduce reliably

We cannot get 100% repro in dev (single worker, low load). So we need
to repro under load. Build a load harness that fires 10,000 jobs at
4 concurrent workers. We see the double-process happen ~50 times per
run. Reproducible.

## Step 2: Form a hypothesis

Hypothesis: "The double-process happens because a worker pops a job
from the queue, starts processing, but the visibility timeout expires
before it finishes. The queue re-delivers the job to another worker.
The original worker finishes and acks. The second worker also
finishes and acks. Both succeeded."

Why this hypothesis:

- We know the queue has a visibility timeout (we set it to 60s)
- The bug correlates with long-running jobs (>45s)
- The bug correlates with high contention (more workers)

## Step 3: Design a discriminating experiment

If the hypothesis is correct, doubling the visibility timeout should
_reduce_ the double-process rate, not eliminate it (because other
factors can cause timeout). We can also check the queue's dead-letter
log: if our hypothesis is right, we should see duplicate job IDs.

Experiment 1: add structured logging with job ID, worker ID, and
ack/nack events. Run the load harness. Sort logs by job ID and look
for double processing.

Experiment 2: bump visibility timeout from 60s to 300s. Run the load
harness. Compare double-process rate.

## Step 4: Run experiments and compare to predictions

- Experiment 1: logs show job X started on worker A, never acked, then
  job X started on worker B and acked. Then worker A _also_ acked job X.
  This matches our prediction.
- Experiment 2: double-process rate dropped from 50/10k to 3/10k.
  Matches the prediction (still some, because other factors exist, but
  a 94% reduction is significant).

Hypothesis confirmed.

## Step 5: Fix the cause

The fix is to make the work idempotent: use a database-level lock when
starting to process a job, so only one worker can ever hold the lease.
This is the _cause_ fix.

A _symptom_ fix would be: deduplicate by job ID in the downstream
service. That would also work, but it leaves the queue in a state
where two workers think they own the same job — a latent bug that
will bite you later.

## Step 6: Add a regression test

A test that fires 1,000 jobs at 8 workers with a 5s visibility
timeout, and asserts: each job is processed exactly once. This test
would have failed before the fix and passes after. Run it in CI under
load on every PR.

## Key takeaway

The "obvious" fix (increase the timeout) would have masked the bug
without fixing it. Hypothesis-driven debugging forced us to find the
_cause_ (lack of idempotency) instead of the _symptom_ (timeout too
short). The regression test prevents recurrence.
