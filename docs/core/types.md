# Types

**Responsibility**: Shared domain types — `Message` and `Role` — used across every other component.

**Role in the system**: `Message` is the universal data unit: every conversation turn, every history entry, every model input and output is a `Message`. `Role` distinguishes `USER`, `ASSISTANT`, `SYSTEM`, and `TOOL` messages. Every component in the system imports and produces these types.

**Dependencies**: None
