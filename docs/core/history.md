# History

**Responsibility**: Append-only message store that tracks per-message token counts and total token consumption.

**Role in the system**: The `History` interface provides the raw conversation log. Agents read it to form prompts, and the `Context` class wraps it with a `ContextManager` to produce trimmed windows. The history is backed by `JsonlHistory` for persistence across sessions.

**Dependencies**: `Message`
