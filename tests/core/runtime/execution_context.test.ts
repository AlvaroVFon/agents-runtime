import { describe, it } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import type { RuntimeConfig } from '@core/runtime/runtime_interfaces.js'

const testConfig: RuntimeConfig = { defaultModelId: 'llama3' }

describe('ExecutionContext', () => {
  it('generates traceId and sessionId on create', () => {
    const ctx = new ExecutionContext(testConfig)
    assert.ok(ctx.traceId)
    assert.ok(ctx.sessionId)
    assert.notStrictEqual(ctx.traceId, ctx.sessionId)
  })

  it('uses provided sessionId when given', () => {
    const ctx = new ExecutionContext(testConfig, 'my-session')
    assert.strictEqual(ctx.sessionId, 'my-session')
  })

  it('sessionId is readonly — reset() preserves it', () => {
    const ctx = new ExecutionContext(testConfig, 'parent-session')
    ctx.reset(testConfig)
    assert.strictEqual(ctx.sessionId, 'parent-session')
  })

  it('reset() rotates traceId but keeps sessionId', () => {
    const ctx = new ExecutionContext(testConfig, 'parent-session')
    const beforeTrace = ctx.traceId
    ctx.reset(testConfig)
    assert.notStrictEqual(ctx.traceId, beforeTrace)
    assert.strictEqual(ctx.sessionId, 'parent-session')
  })

  it('exposes abortSignal', () => {
    const ctx = new ExecutionContext(testConfig)
    assert.ok(ctx.abortSignal instanceof AbortSignal)
    assert.strictEqual(ctx.abortSignal.aborted, false)
  })

  it('cancel aborts the signal', () => {
    const ctx = new ExecutionContext(testConfig)
    ctx.cancel()
    assert.strictEqual(ctx.isCancelled, true)
    assert.strictEqual(ctx.abortSignal.aborted, true)
  })

  it('reset() installs a fresh AbortController', () => {
    const ctx = new ExecutionContext(testConfig)
    ctx.cancel()
    assert.strictEqual(ctx.isCancelled, true)
    ctx.reset(testConfig)
    assert.strictEqual(ctx.isCancelled, false)
    assert.strictEqual(ctx.abortSignal.aborted, false)
  })

  it('multiple contexts have unique traceIds and sessionIds', () => {
    const ctx1 = new ExecutionContext(testConfig)
    const ctx2 = new ExecutionContext(testConfig)
    assert.notStrictEqual(ctx1.traceId, ctx2.traceId)
    assert.notStrictEqual(ctx1.sessionId, ctx2.sessionId)
  })
})
