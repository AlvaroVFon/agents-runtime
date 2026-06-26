import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { Runtime } from '@/core/runtime/runtime.js'
import { RuntimeStatus, StopReason } from '@/core/runtime/runtime.interfaces.js'
import { HealthStatus } from '@/core/provider/types.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { Model } from '@/core/model/model.interface.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { ToolRegistry } from '@/core/tool/tool_registry.js'
import { FinishReason } from '@/core/model/types.js'

const noopToolRegistry = { register: () => {}, getAll: () => [], get: () => { throw new Error('not implemented') } } as unknown as ToolRegistry

function mockProvider(id: string, hasModel: boolean): Provider {
  return {
    providerId: id,
    toolRegistry: noopToolRegistry,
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
    chat: async () => ({ content: '', usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, finishReason: FinishReason.STOP, modelId }),
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({ modelId, providerId, capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 1000 } }),
  }
}

function mockAgent(name: string): Agent {
  return {
    name,
    system: '',
    description: '',
    tools: [],
    execute: async () => ({ content: '', usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, finishReason: FinishReason.STOP, modelId: 'm' }),
  }
}

function mockContext(): Context {
  return {
    history: { messages: [], messageTokens: [], totalTokens: 0, length: 0, add: () => {}, clear: () => {} },
    contextManager: { trim: () => ({ messages: [], tokens: [] }) },
    getWindow: () => ({ messages: [], tokens: [] }),
    addAndWindow: () => ({ messages: [], tokens: [] }),
  }
}

function mockEventBus(): EventBus {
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

describe('step() — agent and model resolution', () => {
  let context: Context
  let history: Context['history'] & { add: (msg: unknown) => void }
  let eventBus: EventBus

  beforeEach(() => {
    context = mockContext()
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add: () => {}, clear: () => {} }
    eventBus = mockEventBus()
  })

  it('resolves an existing agent and model', async () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', true)]
    const runtime = new Runtime(providers, agents, context, history as never, eventBus, { defaultModelId: 'llama3' })
    runtime.start('alice', 'hello')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, null)
    assert.strictEqual(result.iteration, 1)
  })

  it('returns no_agent when agent is not found', async () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', true)]
    const runtime = new Runtime(providers, agents, context, history as never, eventBus, { defaultModelId: 'llama3' })
    runtime.start('bob', 'hello')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.NO_AGENT)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('returns no_provider when no provider has the model', async () => {
    const agents = [mockAgent('alice')]
    const providers = [mockProvider('ollama', false)]
    const runtime = new Runtime(providers, agents, context, history as never, eventBus, { defaultModelId: 'nonexistent' })
    runtime.start('alice', 'hello')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.NO_PROVIDER)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('tries providers in order until one succeeds', async () => {
    const callOrder: string[] = []
    const p1: Provider = {
      providerId: 'p1',
      toolRegistry: noopToolRegistry,
      getModel: async (id: string) => { callOrder.push('p1'); throw new Error('not found') },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const p2: Provider = {
      providerId: 'p2',
      toolRegistry: noopToolRegistry,
      getModel: async (id: string) => { callOrder.push('p2'); return createMockModel('p2', id) },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime([p1, p2], [mockAgent('alice')], context, history as never, eventBus, { defaultModelId: 'm' })
    runtime.start('alice', 'hi')
    const result = await runtime.step()
    assert.deepStrictEqual(callOrder, ['p1', 'p2'])
    assert.strictEqual(result.stopReason, null)
  })

  it('uses state.modelId when set (from start param)', async () => {
    let capturedModelId = ''
    const provider: Provider = {
      providerId: 'p',
      toolRegistry: noopToolRegistry,
      getModel: async (id: string) => { capturedModelId = id; return createMockModel('p', id) },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime([provider], [mockAgent('alice')], context, history as never, eventBus, { defaultModelId: 'default' })
    runtime.start('alice', 'hi', 'custom-llm')
    await runtime.step()
    assert.strictEqual(capturedModelId, 'custom-llm')
  })

  it('falls back to config.defaultModelId when no modelId in start()', async () => {
    let capturedModelId = ''
    const provider: Provider = {
      providerId: 'p',
      toolRegistry: noopToolRegistry,
      getModel: async (id: string) => { capturedModelId = id; return createMockModel('p', id) },
      listModels: async () => [],
      health: async () => ({ status: HealthStatus.OK }),
    }
    const runtime = new Runtime([provider], [mockAgent('alice')], context, history as never, eventBus, { defaultModelId: 'fallback-model' })
    runtime.start('alice', 'hi')
    await runtime.step()
    assert.strictEqual(capturedModelId, 'fallback-model')
  })

  it('sets status to error on no_agent', async () => {
    const runtime = new Runtime([mockProvider('p', true)], [mockAgent('alice')], context, history as never, eventBus, { defaultModelId: 'm' })
    runtime.start('bob', 'hi')
    await runtime.step()
    assert.strictEqual(runtime.getState().status, RuntimeStatus.ERROR)
  })

  it('sets status to error on no_provider', async () => {
    const runtime = new Runtime([mockProvider('p', false)], [mockAgent('alice')], context, history as never, eventBus, { defaultModelId: 'm' })
    runtime.start('alice', 'hi')
    await runtime.step()
    assert.strictEqual(runtime.getState().status, RuntimeStatus.ERROR)
  })
})
