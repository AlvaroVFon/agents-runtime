import { describe, it } from 'node:test'
import assert from 'node:assert'
import type { StopReason, StepResult, RuntimeResult, RuntimeState, RuntimeConfig } from '@/core/runtime/runtime.js'

describe('Runtime types', () => {
  it('StopReason accepts all valid values', () => {
    const reasons: StopReason[] = ['completed', 'max_iterations', 'cancelled', 'error', 'no_agent', 'no_provider']
    assert.strictEqual(reasons.length, 6)
  })

  it('RuntimeConfig defaults are correct', () => {
    const config: RuntimeConfig = { defaultModelId: 'llama3:latest' }
    assert.strictEqual(config.defaultModelId, 'llama3:latest')
    assert.strictEqual(config.maxIterations, undefined)
    assert.strictEqual(config.stopOnError, undefined)
  })

  it('RuntimeState has correct initial structure', () => {
    const state: RuntimeState = {
      status: 'idle',
      agentName: null,
      task: null,
      modelId: null,
      currentIteration: 0,
      toolCallsExecuted: 0,
      startTime: null,
      accumulatedUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    }
    assert.strictEqual(state.status, 'idle')
    assert.strictEqual(state.currentIteration, 0)
  })

  it('StepResult can be constructed', () => {
    const response = {
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: 'stop' as const,
      modelId: 'test',
    }
    const result: StepResult = {
      iteration: 1,
      response,
      toolResults: [],
      shouldContinue: false,
      stopReason: 'completed',
    }
    assert.strictEqual(result.iteration, 1)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('RuntimeResult can be constructed', () => {
    const result: RuntimeResult = {
      output: 'done',
      stopReason: 'completed',
      iterations: 3,
      toolCallsExecuted: 5,
      usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
      durationMs: 1234,
    }
    assert.strictEqual(result.output, 'done')
    assert.strictEqual(result.iterations, 3)
  })
})
