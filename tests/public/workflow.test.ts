import { describe, it, mock, afterEach } from 'node:test'
import assert from 'node:assert'

import { Workflow } from '@/public/workflow.js'
import { Wire } from '@/wire/wire.js'
import { Runtime } from '@core/runtime/runtime.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import type { RuntimeResult } from '@core/runtime/runtime_interfaces.js'

function stubRuntimeResult(overrides: Partial<RuntimeResult> = {}): RuntimeResult {
  return {
    output: 'mock output',
    stopReason: StopReason.COMPLETED,
    iterations: 1,
    toolCallsExecuted: 0,
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    durationMs: 10,
    ...overrides,
  }
}

function stubRuntime(): Runtime {
  const finishResult = stubRuntimeResult()
  return {
    start(_agentName: string, _task: string, _modelId?: string): void {},
    async step() {
      return {
        shouldContinue: false,
        stopReason: StopReason.COMPLETED,
        iteration: 1,
        response: {
          content: 'mock output',
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          finishReason: 'stop' as const,
          modelId: 'test',
        },
        toolResults: [],
      }
    },
    finish(_stopReason: StopReason, _output: string) {
      return finishResult
    },
    stop() {
      return stubRuntimeResult({ output: '', stopReason: StopReason.CANCELLED })
    },
    get parsedOutput() {
      return null
    },
    get sessionId() {
      return 'test-session'
    },
  } as unknown as Runtime
}

describe('Workflow', () => {
  afterEach(() => {
    mock.reset()
  })

  it('constructs with default config', () => {
    const wf = new Workflow()
    assert.ok(wf instanceof Workflow)
  })

  it('constructs with model override', () => {
    const wf = new Workflow({ model: 'gpt-4' })
    assert.ok(wf instanceof Workflow)
  })

  it('run() returns WorkflowResult with ok:true on success', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

    const wf = new Workflow()
    const result = await wf.run('test-agent', 'do something')

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.strictEqual(result.output, 'mock output')
      assert.strictEqual(result.stopReason, StopReason.COMPLETED)
      assert.strictEqual(result.iterations, 1)
      assert.strictEqual(result.durationMs, 10)
    }
  })

  it('run() returns WorkflowResult with ok:false when agent not found', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.start = () => {
        throw new Error("Agent 'unknown' not found")
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.run('unknown', 'task')

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error.includes('unknown'))
    }
  })

  it('run() returns WorkflowResult with ok:false on execution error', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      throw new Error('Runtime creation failed')
    })

    const wf = new Workflow()
    const result = await wf.run('agent', 'task')

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error.includes('Runtime creation failed'))
    }
  })
})

describe('Wire', () => {
  it('createRuntime() returns a fresh Runtime instance', () => {
    const wire = new Wire()
    const runtime = wire.createRuntime()
    assert.ok(runtime instanceof Runtime)
  })
})
