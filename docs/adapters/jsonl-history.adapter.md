# JsonlHistory

**Responsibility**: Implements `History` with an in-memory message list backed by a JSONL file for persistence across sessions.

**Role in the system**: Every message added to the conversation is written to `sessions/history/<sessionId>.jsonl` (under the single `sessionsDir` root) and stored in memory for fast access. Supports `load()` to restore a session from disk, `close()` to finalize the file, and `delete()` to remove it. Token counts are tracked per message and accumulated. The constructor takes `paths` (a `RuntimePaths`) and `sessionId` directly — the path is derived from `paths.sessionsDir + 'history' + sessionId.jsonl` with an optional `filePath` argument for callers that want a custom location.

**Dependencies**: `History` (`@/core/history/history.js`), `Message` (`@/core/types/message.js`), `Logger` (`@/core/logger/logger.interface.js`), `RuntimePaths` (`@/core/paths/runtime_paths.interface.js`)
