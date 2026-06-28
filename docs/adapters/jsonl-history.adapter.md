# JsonlHistory

**Responsibility**: Implements `History` with an in-memory message list backed by a JSONL file for persistence across sessions.

**Role in the system**: Every message added to the conversation is written to `sessions/logs/<id>.jsonl` and stored in memory for fast access. Supports `load()` to restore a session from disk, `close()` to finalize the file, and `delete()` to remove it. Token counts are tracked per message and accumulated.
