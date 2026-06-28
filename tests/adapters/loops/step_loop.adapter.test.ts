import { describe, it, mock } from 'node:test'
import assert from 'node:assert'
import { StepLoop } from '@/adapters/loops/step_loop.adapter.js'
import {
  StopReason,
  type RuntimeResult,
  type StepResult,
} from '@/core/runtime/runtime.interfaces.js'
import { FinishReason } from '@/core/model/types.js'

function stubStepResult(overrides: Partial<StepResult> = {}): StepResult {
  return {
    iteration: 1,
    response: {
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'm',
    },
    toolResults: [],
    shouldContinue: false,
    stopReason: StopReason.COMPLETED,
    ...overrides,
  }
}

function stubRuntimeResult(overrides: Partial<RuntimeResult> = {}): RuntimeResult {
  return {
    output: '',
    stopReason: StopReason.COMPLETED,
    iterations: 1,
    toolCallsExecuted: 0,
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    durationMs: 10,
    ...overrides,
  }
}

function createMockRuntime() {
  return {
    start: mock.fn(),
    step: mock.fn(async (): Promise<StepResult> => stubStepResult()),
    finish: mock.fn((_reason?: StopReason): RuntimeResult => stubRuntimeResult()),
    stop: mock.fn((): RuntimeResult => stubRuntimeResult({ stopReason: StopReason.CANCELLED })),
  }
}

describe('StepLoop', () => {
  it('calls start once, step once, and finish on completion', async () => {
    const runtime = createMockRuntime()
    const loop = new StepLoop(runtime as never)

    const result = await loop.execute('agent', 'task')

    assert.strictEqual(runtime.start.mock.calls.length, 1)
    assert.strictEqual(runtime.start.mock.calls[0]?.arguments[0], 'agent')
    assert.strictEqual(runtime.start.mock.calls[0]?.arguments[1], 'task')

    assert.strictEqual(runtime.step.mock.calls.length, 1)

    assert.strictEqual(runtime.finish.mock.calls.length, 1)
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
  })

  it('passes modelId to start when provided', async () => {
    const runtime = createMockRuntime()
    const loop = new StepLoop(runtime as never)

    await loop.execute('agent', 'task', 'llama3')

    assert.strictEqual(runtime.start.mock.calls[0]?.arguments[2], 'llama3')
  })

  it('loops while shouldContinue is true', async () => {
    const runtime = createMockRuntime()
    let callCount = 0
    runtime.step = mock.fn(async (): Promise<StepResult> => {
      callCount++
      return stubStepResult({ shouldContinue: callCount < 3, iteration: callCount })
    })
    const loop = new StepLoop(runtime as never)

    await loop.execute('agent', 'task')

    assert.strictEqual(runtime.step.mock.calls.length, 3)
    assert.strictEqual(runtime.finish.mock.calls.length, 1)
  })

  it('calls stop when step throws', async () => {
    const runtime = createMockRuntime()
    runtime.step = mock.fn(async (): Promise<StepResult> => {
      throw new Error('step failed')
    })
    const loop = new StepLoop(runtime as never)

    const result = await loop.execute('agent', 'task')

    assert.strictEqual(runtime.stop.mock.calls.length, 1)
    assert.strictEqual(result.stopReason, StopReason.CANCELLED)
  })

  it('does not call finish when step throws', async () => {
    const runtime = createMockRuntime()
    runtime.step = mock.fn(async (): Promise<StepResult> => {
      throw new Error('step failed')
    })
    const loop = new StepLoop(runtime as never)

    await loop.execute('agent', 'task')

    assert.strictEqual(runtime.finish.mock.calls.length, 0)
  })

  it('calls stop when cancelled during loop', async () => {
    const runtime = createMockRuntime()
    runtime.step = mock.fn(async (): Promise<StepResult> => {
      throw new Error('Runtime was cancelled')
    })
    const loop = new StepLoop(runtime as never)

    const result = await loop.execute('agent', 'task')

    assert.strictEqual(runtime.stop.mock.calls.length, 1)
    assert.strictEqual(result.stopReason, StopReason.CANCELLED)
  })

  it('returns RuntimeResult with correct accumulated state', async () => {
    const runtime = createMockRuntime()
    const expectedResult = stubRuntimeResult({
      stopReason: StopReason.COMPLETED,
      iterations: 3,
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      durationMs: 100,
    })
    runtime.finish = mock.fn((): RuntimeResult => expectedResult)
    const loop = new StepLoop(runtime as never)

    const result = await loop.execute('agent', 'task')

    assert.strictEqual(result, expectedResult)
    assert.strictEqual(result.iterations, 3)
    assert.strictEqual(result.usage.totalTokens, 30)
  })

  it('passes stopReason from last step to finish', async () => {
    const runtime = createMockRuntime()
    runtime.finish = mock.fn(
      (reason?: StopReason): RuntimeResult =>
        stubRuntimeResult({ stopReason: reason ?? StopReason.COMPLETED }),
    )
    let callCount = 0
    runtime.step = mock.fn(async (): Promise<StepResult> => {
      callCount++
      return stubStepResult({
        shouldContinue: callCount < 2,
        stopReason: callCount === 2 ? StopReason.MAX_ITERATIONS : StopReason.COMPLETED,
        iteration: callCount,
      })
    })
    const loop = new StepLoop(runtime as never)

    await loop.execute('agent', 'task')

    assert.strictEqual(runtime.finish.mock.calls.length, 1)
    assert.strictEqual(runtime.finish.mock.calls[0]?.arguments[0], StopReason.MAX_ITERATIONS)
  })
})
