import { describe, it } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import type { RuntimeConfig } from '@/core/runtime/runtime.interfaces.js'

const testConfig: RuntimeConfig = { defaultModelId: 'llama3' }

describe('ExecutionContext', () => {
  it('generates traceId and sessionId on create', () => {
    const ctx = ExecutionContext.create(testConfig)
    assert.ok(ctx.traceId)
    assert.ok(ctx.sessionId)
    assert.notStrictEqual(ctx.traceId, ctx.sessionId)
  })

  it('uses provided sessionId when given', () => {
    const ctx = ExecutionContext.create(testConfig, 'my-session')
    assert.strictEqual(ctx.sessionId, 'my-session')
  })

  it('stores the config', () => {
    const ctx = ExecutionContext.create(testConfig)
    assert.strictEqual(ctx.config.defaultModelId, 'llama3')
  })

  it('sets startTime on creation', () => {
    const before = Date.now()
    const ctx = ExecutionContext.create(testConfig)
    assert.ok(ctx.startTime >= before)
    assert.ok(ctx.startTime <= Date.now())
  })

  it('exposes abortSignal', () => {
    const ctx = ExecutionContext.create(testConfig)
    assert.ok(ctx.abortSignal instanceof AbortSignal)
    assert.strictEqual(ctx.abortSignal.aborted, false)
  })

  it('cancel aborts the signal', () => {
    const ctx = ExecutionContext.create(testConfig)
    ctx.cancel()
    assert.strictEqual(ctx.isCancelled, true)
    assert.strictEqual(ctx.abortSignal.aborted, true)
  })

  it('multiple contexts have unique traceIds', () => {
    const ctx1 = ExecutionContext.create(testConfig)
    const ctx2 = ExecutionContext.create(testConfig)
    assert.notStrictEqual(ctx1.traceId, ctx2.traceId)
    assert.notStrictEqual(ctx1.sessionId, ctx2.sessionId)
  })
})
