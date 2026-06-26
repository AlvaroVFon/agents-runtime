import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import { Runtime } from '@/core/runtime/runtime.js'
import { InMemoryStateStore } from '@/adapters/state/in_memory_store.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { RuntimeConfig } from '@/core/runtime/runtime.interfaces.js'
import { RuntimeStatus, StopReason } from '@/core/runtime/runtime.interfaces.js'
import { Role } from '@/core/types/message.js'
import { HealthStatus } from '@/core/provider/types.js'
import type { Model } from '@/core/model/model.interface.js'
import { FinishReason } from '@/core/model/types.js'

function createMockProvider(): Provider {
  const getModel = async (): Promise<Model> => ({
    modelId: 'test-model',
    providerId: 'mock',
    capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 0 },
    tools: [],
    chat: async () => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'test-model',
    }),
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId: 'test-model',
      providerId: 'mock',
      capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 0 },
    }),
  })
  return {
    providerId: 'mock',
    getModel,
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

function createMockAgent(name = 'test-agent'): Agent {
  return {
    name,
    system: '',
    description: '',
    tools: [],
    execute: async () => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'mock',
    }),
  }
}

function createMockContext(): Context {
  return {
    history: {
      messages: [],
      messageTokens: [],
      totalTokens: 0,
      length: 0,
      add: () => {},
      clear: () => {},
    },
    contextManager: { trim: () => ({ messages: [], tokens: [] }) },
    getWindow: () => ({ messages: [], tokens: [] }),
    addAndWindow: () => ({ messages: [], tokens: [] }),
  }
}

function createMockEventBus(): EventBus {
  return {
    emit: () => {},
    on: () => ({ [Symbol.dispose]: () => {} }),
    once: () => ({ [Symbol.dispose]: () => {} }),
    off: () => {},
    removeAllListeners: () => {},
    use: () => ({ [Symbol.dispose]: () => {} }),
    getStore: () => undefined,
  }
}

function makeRuntime(config?: Partial<RuntimeConfig>): Runtime {
  return new Runtime(
    [createMockProvider()],
    [createMockAgent()],
    createMockContext(),
    createMockContext().history as unknown as History,
    createMockEventBus(),
    [],
    { defaultModelId: 'test-model', ...config },
    new InMemoryStateStore(),
    new ExecutionContext({ defaultModelId: 'm' }),
  )
}

describe('Runtime class', () => {
  let runtime: Runtime

  beforeEach(() => {
    runtime = makeRuntime()
  })

  it('starts in idle state', () => {
    const s = runtime.getState()
    assert.strictEqual(s.status, RuntimeStatus.IDLE)
    assert.strictEqual(s.currentIteration, 0)
  })

  it('start() transitions to running', () => {
    runtime.start('test-agent', 'do something')
    const s = runtime.getState()
    assert.strictEqual(s.status, RuntimeStatus.RUNNING)
    assert.strictEqual(s.agentName, 'test-agent')
    assert.strictEqual(s.task, 'do something')
  })

  it('start() with modelId stores it', () => {
    runtime.start('test-agent', 'task', 'custom-model')
    assert.strictEqual(runtime.getState().modelId, 'custom-model')
  })

  it('start() without modelId leaves it null', () => {
    runtime.start('test-agent', 'task')
    assert.strictEqual(runtime.getState().modelId, null)
  })

  it('start() throws if already running', () => {
    runtime.start('test-agent', 'task')
    assert.throws(() => runtime.start('test-agent', 'another'), { message: /idle/i })
  })

  it('start() throws if agent does not exist', () => {
    assert.throws(() => runtime.start('unknown', 'task'), { message: /not found/i })
  })

  it('step() throws if not running', async () => {
    await assert.rejects(() => runtime.step(), { message: /not running/i })
  })

  it('step() increments iteration', async () => {
    runtime.start('test-agent', 'task')
    await runtime.step()
    assert.strictEqual(runtime.getState().currentIteration, 1)
    await runtime.step()
    assert.strictEqual(runtime.getState().currentIteration, 2)
  })

  it('finish() returns RuntimeResult and resets to idle', () => {
    runtime.start('test-agent', 'task', 'm1')
    const result = runtime.finish()
    assert.ok(result.durationMs >= 0)
    assert.strictEqual(result.iterations, 0)
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    assert.strictEqual(runtime.getState().status, RuntimeStatus.IDLE)
  })

  it('finish() preserves provided stopReason', () => {
    runtime.start('test-agent', 'task')
    const result = runtime.finish(StopReason.MAX_ITERATIONS)
    assert.strictEqual(result.stopReason, StopReason.MAX_ITERATIONS)
  })

  it('finish() throws if not running', () => {
    assert.throws(() => runtime.finish(), { message: /not running/i })
  })

  it('stop() returns result with StopReason.CANCELLED', () => {
    runtime.start('test-agent', 'task')
    const result = runtime.stop()
    assert.strictEqual(result.stopReason, StopReason.CANCELLED)
    assert.ok(result.durationMs >= 0)
  })

  it('stop() sets status to IDLE', () => {
    runtime.start('test-agent', 'task')
    runtime.stop()
    assert.strictEqual(runtime.getState().status, RuntimeStatus.IDLE)
  })

  it('stop() throws if runtime is idle', () => {
    assert.throws(() => runtime.stop(), { message: /not running/i })
  })

  it('reset() clears state to idle defaults', () => {
    runtime.start('test-agent', 'task')
    runtime.reset()
    const s = runtime.getState()
    assert.strictEqual(s.status, RuntimeStatus.IDLE)
    assert.strictEqual(s.agentName, null)
    assert.strictEqual(s.currentIteration, 0)
  })

  it('start() adds user message to history', () => {
    const history = createMockContext().history as unknown as History
    const called: unknown[] = []
    history.add = (msg: unknown) => {
      called.push(msg)
    }
    const r = new Runtime(
      [createMockProvider()],
      [createMockAgent()],
      createMockContext(),
      history,
      createMockEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    r.start('test-agent', 'hello there')
    assert.strictEqual(called.length, 1)
    const msg = called[0] as { role: string; content: string }
    assert.strictEqual(msg.role, Role.USER)
    assert.strictEqual(msg.content, 'hello there')
  })
})
