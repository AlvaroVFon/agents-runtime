import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import { HealthStatus } from '@core/provider/types.js'
import type { Agent } from '@core/agent/agent_interface.js'
import type { Context } from '@core/context/context.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { Model } from '@core/model/model_interface.js'
import type { Provider } from '@core/provider/provider_interface.js'
import { FinishReason } from '@core/model/types.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'

function mockProvider(id: string, hasModel: boolean): Provider {
  return {
    providerId: id,
    getModel: async (modelId: string) => {
      if (!hasModel) throw new Error(`model ${modelId} not found on ${id}`)
      return createMockModel(id, modelId)
    },
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

function createMockModel(providerId: string, modelId: string): Model {
  return {
    modelId,
    providerId,
    capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 1000 },
    tools: [],
    chat: async () => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId,
    }),
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId,
      providerId,
      capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 1000 },
    }),
  }
}

function mockAgent(name: string): Agent {
  const outputParser = new OutputParser(new OutputStrategiesRegistry())

  return {
    name,
    system: '',
    description: '',
    tools: [],
    outputKind: OutputKind.GENERAL,
    execute: async () => ({
      content: JSON.stringify({ reasoning: 'ok', summary: 'done' }),
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'm',
    }),
    parseOutput: (content: string) => outputParser.parse(content, OutputKind.GENERAL),
  }
}

function mockContext(): Context {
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

function mockEventBus(): EventBus {
  return {
    emit: () => {},
    on: () => ({ [Symbol.dispose]: () => {} }),
    once: () => ({ [Symbol.dispose]: () => {} }),
    off: () => {},
    removeAllListeners: () => {},

    getStore: () => undefined,
  }
}

describe('step() — agent and model resolution', () => {
  let context: Context
  let history: Context['history'] & { add: (msg: unknown) => void }
  let eventBus: EventBus

  beforeEach(() => {
    context = mockContext()
    history = {
      messages: [],
      messageTokens: [],
      totalTokens: 0,
      length: 0,
      add: () => {},
      clear: () => {},
    }
    eventBus = mockEventBus()
  })

  it('resolves an existing agent and model', async () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', true)]
    const runtime = new Runtime(
      providers,
      agents,
      context,
      history as never,
      eventBus,
      {
        defaultModelId: 'llama3',
      },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hello')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    assert.strictEqual(result.iteration, 1)
  })

  it('start() throws when agent is not found', () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', true)]
    const runtime = new Runtime(
      providers,
      agents,
      context,
      history as never,
      eventBus,
      {
        defaultModelId: 'llama3',
      },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    assert.throws(() => runtime.start('bob', 'hello'), { message: /not found/i })
  })

  it('rejects step() when no provider has the model', async () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', false)]
    const runtime = new Runtime(
      providers,
      agents,
      context,
      history as never,
      eventBus,
      {
        defaultModelId: 'nonexistent',
      },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hello')
    await assert.rejects(() => runtime.step())
  })

  it('tries providers in order until one succeeds', async () => {
    const callOrder: string[] = []
    const p1: Provider = {
      providerId: 'p1',
      getModel: async (_id: string) => {
        callOrder.push('p1')
        throw new Error('not found')
      },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const p2: Provider = {
      providerId: 'p2',
      getModel: async (id: string) => {
        callOrder.push('p2')
        return createMockModel('p2', id)
      },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime(
      [p1, p2],
      [mockAgent('alice')],
      context,
      history as never,
      eventBus,
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hi')
    const result = await runtime.step()
    assert.deepStrictEqual(callOrder, ['p1', 'p2'])
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
  })

  it('uses state.modelId when set (from start param)', async () => {
    let capturedModelId = ''
    const provider: Provider = {
      providerId: 'p',
      getModel: async (id: string) => {
        capturedModelId = id
        return createMockModel('p', id)
      },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime(
      [provider],
      [mockAgent('alice')],
      context,
      history as never,
      eventBus,
      { defaultModelId: 'default' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hi', 'custom-llm')
    await runtime.step()
    assert.strictEqual(capturedModelId, 'custom-llm')
  })

  it('falls back to config.defaultModelId when no modelId in start()', async () => {
    let capturedModelId = ''
    const provider: Provider = {
      providerId: 'p',
      getModel: async (id: string) => {
        capturedModelId = id
        return createMockModel('p', id)
      },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime(
      [provider],
      [mockAgent('alice')],
      context,
      history as never,
      eventBus,
      { defaultModelId: 'fallback-model' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hi')
    await runtime.step()
    assert.strictEqual(capturedModelId, 'fallback-model')
  })

  it('sets status to error on no_provider', async () => {
    const runtime = new Runtime(
      [mockProvider('p', false)],
      [mockAgent('alice')],
      context,
      history as never,
      eventBus,
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('alice', 'hi')
    await assert.rejects(() => runtime.step())
    assert.throws(() => runtime.start('alice', 'hi'), { message: /idle/i })
  })
})
