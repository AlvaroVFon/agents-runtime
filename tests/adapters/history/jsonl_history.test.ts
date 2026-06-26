import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert'
import { access, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { JsonlHistory } from '@/adapters/history/jsonl_history.js'
import type { Logger } from '@/core/logger/logger.interface.js'
import { Role, type Message } from '@/core/types/message.js'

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

describe('JsonlHistory', () => {
  let path: string
  let history: JsonlHistory

  afterEach(async () => {
    await history?.close().catch(() => {})
    await unlink(path).catch(() => {})
  })

  it('creates file on first add', async () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)
    history.add({ role: Role.USER, content: 'hello' }, 10)
    await history.close()

    await access(path)
    const content = await readFile(path, 'utf-8')
    assert.ok(content.length > 0)
    assert.ok(content.includes('"role":"user"'))
  })

  it('adds and retrieves messages', () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)
    const msg: Message = { role: Role.USER, content: 'hi' }

    history.add(msg, 42)

    assert.strictEqual(history.length, 1)
    assert.strictEqual(history.totalTokens, 42)
    assert.strictEqual(history.messages[0], msg)
    assert.deepStrictEqual(history.messageTokens, [42])
  })

  it('accumulates tokens and messages', () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)

    history.add({ role: Role.USER, content: 'a' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'b' }, 20)

    assert.strictEqual(history.length, 2)
    assert.strictEqual(history.totalTokens, 30)
  })

  it('clear resets state', () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)
    history.add({ role: Role.USER, content: 'x' }, 5)
    history.clear()

    assert.strictEqual(history.length, 0)
    assert.strictEqual(history.totalTokens, 0)
  })

  it('loads from existing file', async () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)
    history.add({ role: Role.USER, content: 'hello' }, 10)
    history.add({ role: Role.ASSISTANT, content: 'world' }, 20)
    await history.close()

    const loaded = await JsonlHistory.load(path, noopLogger)

    assert.strictEqual(loaded.length, 2)
    assert.strictEqual(loaded.totalTokens, 30)
    assert.deepStrictEqual(loaded.messageTokens, [10, 20])
    assert.strictEqual(loaded.messages[0]!.role, Role.USER)
    assert.strictEqual(loaded.messages[0]!.content, 'hello')
    assert.strictEqual(loaded.messages[1]!.role, Role.ASSISTANT)
    assert.strictEqual(loaded.messages[1]!.content, 'world')

    await loaded.close()
  })

  it('load returns empty history for missing file', async () => {
    path = tmpPath()
    const loaded = await JsonlHistory.load(path, noopLogger)

    assert.strictEqual(loaded.length, 0)
    assert.strictEqual(loaded.totalTokens, 0)

    await loaded.close()
  })

  it('delete removes the file', async () => {
    path = tmpPath()
    history = new JsonlHistory(noopLogger, path)
    history.add({ role: Role.USER, content: 'x' })
    await history.close()

    await access(path)
    await history.delete()

    await assert.rejects(() => access(path))
  })

  it('uses default filePath when none is provided', () => {
    const h = new JsonlHistory(noopLogger)
    assert.strictEqual(h.length, 0)
  })
})
