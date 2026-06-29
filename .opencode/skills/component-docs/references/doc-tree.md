# Component Documentation Tree

```
docs/
  core/          ← one per src/core/ module
    runtime.md
    events.md
    model.md
    provider.md
    tool.md
    agent.md
    history.md
    context.md
    loop.md
    config.md
    logger.md
    estimator.md
    types.md
    output_parser.md
    output_strategy.md
  adapters/      ← adapters with meaningful behavior or design decisions
    event-bus.adapter.md
    file-event-store.adapter.md
    console-event.subscriber.md
    stats-collector.subscriber.md
    jsonl-history.adapter.md
```

`docs/core/` is reserved for interfaces, types, and contracts in `src/core/`. Skip trivial types.

`docs/adapters/` is for adapters that introduce meaningful behavior or design decisions. Skip trivial wrappers.
