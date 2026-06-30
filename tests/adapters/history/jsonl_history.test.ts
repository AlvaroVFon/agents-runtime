import { describe, it } from 'node:test'
import assert from 'node:assert'
import { access, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { JsonlHistory } from '@adapters/history/jsonl_history.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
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

function tmpPath(): string {
  return join(
    tmpdir(),
    `jsonl_history_test_${Date.now()}_${Math.random().toString(36).slice(2)}.jsonl`,
  )
}

function freshPaths(logsDir?: string): FilePaths {
  return new FilePaths({
    logsDir:
      logsDir ?? join(tmpdir(), `jlh_logs_${Date.now()}_${Math.random().toString(36).slice(2)}`),
  })
}

describe('JsonlHistory', () => {
  it('creates file on first add', async () => {
    const path = tmpPath()
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: path }),
      'test-session',
    )
    history.add({ role: Role.USER, content: 'hello' }, 10)
    await history.close()

    await access(path)
    const content = await readFile(path, 'utf-8')
    assert.ok(content.length > 0)
    assert.ok(content.includes('"role":"user"'))

    await unlink(path).catch(() => {})
  })

  it('adds and retrieves messages', () => {
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: tmpPath() }),
      'test-session',
    )
    const msg: Message = { role: Role.USER, content: 'hi' }

    history.add(msg, 42)

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.totalTokens, 42)
    assert.strictEqual(history.messages[0], msg)
    assert.deepStrictEqual(history.messageTokens, [42])
  })

  it('accumulates tokens and messages', () => {
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: tmpPath() }),
      'test-session',
    )

    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'b' }, 20)

    assert.strictEqual(history.length, 2)
    assert.strictEqual(history.totalTokens, 30)
  })

  it('clear resets state', () => {
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: tmpPath() }),
      'test-session',
    )
    history.add({ role: Role.USER, content: 'x' }, 5)
    history.clear()

    assert.strictEqual(history.length, 0)
    assert.strictEqual(history.totalTokens, 0)
  })

  it('writes valid JSONL format', async () => {
    const path = tmpPath()
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: path }),
      'test-session',
    )
    history.add({ role: Role.USER, content: 'hello' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'world' }, 20)
    await history.close()

    const content = await readFile(path, 'utf-8')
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

    await unlink(path).catch(() => {})
  })

  it('delete removes the file', async () => {
    const path = tmpPath()
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: path }),
      'test-session',
    )
    history.add({ role: Role.USER, content: 'x' })
    await history.close()

    await access(path)
    await history.delete()

    await assert.rejects(() => access(path))
  })

  it('resolves path from configured historyPath', () => {
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(freshPaths(), { historyPath: '/custom/path.jsonl' }),
      'test-session',
    )
    assert.strictEqual(history.filePath, '/custom/path.jsonl')
  })

  it('resolves session path under paths.logsDir when historyPath is empty', () => {
    const paths = freshPaths('/my-logs')
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(paths, { historyPath: '' }),
      'my-session',
    )
    assert.ok(history.filePath.endsWith('/my-logs/my-session.jsonl'), `got: ${history.filePath}`)
  })

  it('resolves unknown path under paths.logsDir when no sessionId', () => {
    const paths = freshPaths('/some-logs')
    const history = new JsonlHistory(
      noopLogger,
      new DefaultConfigService(paths, { historyPath: '' }),
    )
    assert.ok(history.filePath.endsWith('/some-logs/unknown.jsonl'), `got: ${history.filePath}`)
  })
})
