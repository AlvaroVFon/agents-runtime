# Architecture Anti-Patterns

Patterns that look like solutions but create more problems than they
solve. Recognize them in code reviews and in your own design proposals.

## Distributed monolith

You split a monolith into microservices but the services cannot be
deployed independently — every deploy requires coordinating changes
across multiple services. You have all the complexity of microservices
plus the coupling of a monolith.

**Symptoms:** coordinated deploys, shared database, "we need to deploy
service A and B together", version pinning across services.

**Fix:** if services share a database, they are not services, they
are one service. Either share the database and call it a monolith, or
give each service its own data and use APIs/events to share.

## Resume-driven design

Choosing a technology because it looks good on a CV, not because it
fits the problem. "We need Kafka for our 200-events-per-day use case
because Kafka is what FAANG uses."

**Symptoms:** technology choices that are 10x more complex than the
problem requires, hiring decisions that prioritize exotic skills.

**Fix:** "boring" technology is usually the right choice. Postgres,
SQLite, REST, serverless — these are not exciting but they work,
are well-understood, and are easy to hire for.

## Big ball of mud

The system has no discernible architecture. Everything depends on
everything. No layers, no boundaries, no contracts. It works by
accident.

**Symptoms:** "don't touch that file, it's load-bearing", "only Alice
understands the auth flow", "we tried to refactor that and it broke
everything."

**Fix:** carve out a core (data model, business rules) and make the
rest depend on it, not the other way around. Even within a monolith,
you can have a layered architecture. Start with: domain → application
→ infrastructure.

## Premature optimization

Optimizing for scale you do not have. Adding caching, sharding, and
async pipelines for a system that handles 10 requests per day.

**Symptoms:** "we'll need this when we have 1M users", complex
infrastructure for simple problems, premature microservices.

**Fix:** design for 10x current load, not 1000x. When you hit 10x,
optimize. The shape of the system at 10x is usually different from
the shape at 1000x; you do not know which optimizations will matter
until you get there.

## Magical framework

A framework that "just works" by doing a lot of things you cannot
see. When something breaks, you cannot debug it because the
abstractions leak. When you need to do something the framework does
not support, you fight it.

**Symptoms:** "I don't know why it works, but it does", "we can't
migrate off this", "the upgrade broke 40 things."

**Fix:** prefer frameworks that are explicit over magical ones. If
you cannot explain how a piece of code runs in 5 minutes, you have
too much magic.

## Inner-platform effect

Building a custom abstraction to avoid "the limitations" of the
underlying platform. The custom abstraction now has the same
limitations plus its own bugs.

**Examples:** writing your own ORM because the existing one is "too
limiting", building a custom queue because Kafka is "too complex".

**Fix:** assume the platform authors knew what they were doing. The
limits you hit are usually there for a reason. If you must build a
custom layer, build it small and well-scoped.
