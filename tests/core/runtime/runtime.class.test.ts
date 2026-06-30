import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import type { Agent } from '@core/agent/agent_interface.js'
import type { Context } from '@core/context/context.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { History } from '@core/history/history_interface.js'
import type { Provider } from '@core/provider/provider_interface.js'
import type { RuntimeConfig } from '@core/runtime/runtime_interfaces.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import { Role } from '@core/types/message_types.js'
import { HealthStatus } from '@core/provider/types.js'
import type { Model } from '@core/model/model_interface.js'
import { FinishReason } from '@core/model/types.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'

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
  const outputParser = new OutputParser(new OutputStrategiesRegistry())

  return {
    name,
    system: '',
    description: '',
    tools: [],
    outputKind: OutputKind.GENERAL,
    execute: async () => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'mock',
    }),
    parseOutput: (content: string) => outputParser.parse(content, OutputKind.GENERAL),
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
  } as unknown as Context
}

function createMockEventBus(): EventBus {
  return {
    emit: () => {},
    on: () => ({ [Symbol.dispose]: () => {} }),
    once: () => ({ [Symbol.dispose]: () => {} }),
    off: () => {},
    removeAllListeners: () => {},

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
    { defaultModelId: 'test-model', ...config },

    new ExecutionContext({ defaultModelId: 'm' }),
  )
}

describe('Runtime class', () => {
  let runtime: Runtime

  beforeEach(() => {
    runtime = makeRuntime()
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
    const step1 = await runtime.step()
    assert.strictEqual(step1.iteration, 1)
    const step2 = await runtime.step()
    assert.strictEqual(step2.iteration, 2)
  })

  it('finish() returns RuntimeResult and resets to idle', () => {
    runtime.start('test-agent', 'task', 'm1')
    const result = runtime.finish()
    assert.ok(result.durationMs >= 0)
    assert.strictEqual(result.iterations, 0)
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    assert.throws(() => runtime.finish(), { message: /not running/i })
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
    assert.throws(() => runtime.finish(), { message: /not running/i })
  })

  it('stop() throws if runtime is idle', () => {
    assert.throws(() => runtime.stop(), { message: /not running/i })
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
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    r.start('test-agent', 'hello there')
    assert.strictEqual(called.length, 1)
    const msg = called[0] as { role: string; content: string }
    assert.strictEqual(msg.role, Role.USER)
    assert.strictEqual(msg.content, 'hello there')
  })
})
