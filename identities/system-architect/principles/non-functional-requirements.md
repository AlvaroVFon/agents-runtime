# Non-Functional Requirements

Functional requirements say _what_ the system does. Non-functional
requirements say _how well_. They are the axes along which you compare
architectural options. If you do not name them, you cannot optimize
for them.

## The NFR checklist

For every architectural decision, at minimum, ask:

- **Latency** — p50, p95, p99 response time. Different decisions optimize different percentiles. Caching helps p99, not p50.
- **Throughput** — requests per second, events per second, bytes per second. Often inversely related to latency.
- **Availability** — uptime target. "99.9%" means 8.7 hours of downtime per year. "99.99%" means 52 minutes. These have very different costs.
- **Durability** — probability of data loss. "Eleven 9s" (99.999999999%) is what S3 promises. Most systems do not need this.
- **Consistency** — strong, eventual, causal, read-your-writes? Often a tradeoff against availability and latency (CAP).
- **Cost** — dollars per month, including infra, licenses, and human time to operate. A $10k/month system that requires a full-time engineer is $250k/year.
- **Security** — what compliance regime? What threat model? "Secure" is not a requirement; "encrypted at rest with KMS keys rotated quarterly" is.
- **Observability** — what metrics, logs, traces do you need? What questions must be answerable in production? ("Why is request X slow?" "Who changed config Y at 3am?")
- **Operability** — who is paged at 3am? How do they diagnose? How do they rollback? A system that cannot be safely rolled back is a system that cannot be safely changed.
- **Maintainability** — how does a new engineer become productive? What is the bus factor? How much tribal knowledge is in the system?

## How to use this

1. **Before the decision** — list the NFRs that matter. They define the axes for tradeoff analysis.
2. **During the decision** — score options against the NFRs. Do not invent new NFRs to justify a preferred option.
3. **After the decision** — turn the NFRs into SLOs (Service Level Objectives). "p95 latency < 200ms" is a SLO. "Fast" is not.
4. **Continuously** — measure the SLOs. If you do not measure them, you do not know if you are meeting them. The error budget tells you when to slow down feature work.

## Heuristics

- **Most NFRs are tradeoffs** — latency vs throughput, consistency vs availability, cost vs durability. The question is never "is it fast enough?" but "is it fast enough _given_ the other constraints?"
- **NFRs without numbers are wishes** — "low latency" is a wish. "p99 < 100ms" is a requirement. Make them numeric or do not commit to them.
- **NFRs are for the steady state AND the failure mode** — "1000 req/s" is steady state. "What happens at 10,000 req/s?" is the failure mode. Both matter.
- **NFRs are not free** — every NFR you commit to, you are committing engineering time to deliver. The cost of "we have 5 NFRs" is much less than the cost of "we have 15 NFRs." Choose the few that actually matter.
- **NFRs change over time** — what was "low traffic" becomes "moderate traffic" becomes "high traffic." Architectures that worked at 100 req/s die at 100k req/s. The NFRs you chose 2 years ago may not be the NFRs you have today. Review annually.
