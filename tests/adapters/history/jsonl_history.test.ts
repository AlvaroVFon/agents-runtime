import { describe, it } from 'node:test'
import assert from 'node:assert'
import { access, readFile, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

import { JsonlHistory } from '@adapters/history/jsonl_history.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import type { Logger } from '@core/logger/logger_interface.js'
import { Role, type Message } from '@core/types/message_types.js'

const noopLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => noopLogger,
}

function freshPaths(sessionsDir?: string): FilePaths {
  return new FilePaths({
    sessionsDir:
      sessionsDir ??
      join(tmpdir(), `jlh_sessions_${Date.now()}_${Math.random().toString(36).slice(2)}`),
  })
}

describe('JsonlHistory', () => {
  it('creates file on first add', async () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'test-session')
    history.add({ role: Role.USER, content: 'hello' }, 10)
    await history.close()

    const expected = resolve(paths.sessionsDir, 'history', 'test-session.jsonl')
    await access(expected)
    const content = await readFile(expected, 'utf-8')
    assert.ok(content.length > 0)
    assert.ok(content.includes('"role":"user"'))

    await unlink(expected).catch(() => {})
  })

  it('adds and retrieves messages', () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'test-session')
    const msg: Message = { role: Role.USER, content: 'hi' }

    history.add(msg, 42)

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.messages[0], msg)
    assert.deepStrictEqual(history.messageTokens, [42])
  })

  it('accumulates tokens and messages', () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'test-session')

    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'b' }, 20)

    assert.strictEqual(history.length, 2)
  })

  it('beginExecution does not clear accumulated messages', () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'test-session')

    history.add({ role: Role.USER, content: 'first' }, 10)
    assert.strictEqual(history.length, 1)

    history.beginExecution('trace-new')
    assert.strictEqual(history.length, 1, 'should retain messages after beginExecution')
    assert.strictEqual(history.messages[0]?.content, 'first')
  })

  it('all messages across traces write to a single session file', async () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'single-file-session')

    history.add({ role: Role.USER, content: 'before' }, 5)
    history.beginExecution('trace-1')
    history.add({ role: Role.ASSISTANT, content: 'during-t1' }, 10)
    history.beginExecution('trace-2')
    history.add({ role: Role.ASSISTANT, content: 'during-t2' }, 15)
    await history.close()

    const expected = resolve(paths.sessionsDir, 'history', 'single-file-session.jsonl')
    const content = await readFile(expected, 'utf-8')
    const lines = content.trim().split('\n')
    assert.strictEqual(lines.length, 3)
    assert.ok(JSON.parse(lines[0]!).msg.content === 'before')
    assert.ok(JSON.parse(lines[1]!).msg.content === 'during-t1')
    assert.ok(JSON.parse(lines[2]!).msg.content === 'during-t2')

    await unlink(expected).catch(() => {})
  })

  it('writes valid JSONL format', async () => {
    const paths = freshPaths()
    const history = new JsonlHistory(noopLogger, paths, 'test-session')
    history.add({ role: Role.USER, content: 'hello' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'world' }, 20)
    await history.close()

    const expected = resolve(paths.sessionsDir, 'history', 'test-session.jsonl')
    const content = await readFile(expected, 'utf-8')
    const lines = content.trim().split('\n')
    assert.strictEqual(lines.length, 2)

    const first = JSON.parse(lines[0]!)
    assert.strictEqual(first.msg.role, 'user')
    assert.strictEqual(first.msg.content, 'hello')
    assert.strictEqual(first.tokens, 10)

    const second = JSON.parse(lines[1]!)
    assert.strictEqual(second.msg.role, 'assistant')
    assert.strictEqual(second.msg.content, 'world')
    assert.strictEqual(second.tokens, 20)

    await unlink(expected).catch(() => {})
  })
})
