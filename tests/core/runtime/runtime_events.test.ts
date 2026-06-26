import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import { Runtime } from '@/core/runtime/runtime.js'
import { InMemoryStateStore } from '@/adapters/state/in_memory_store.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import { EventType } from '@/core/events/types.js'
import type { History } from '@/core/history/history.js'
import type { Message } from '@/core/types/message.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { FinishReason } from '@/core/model/types.js'
import { HealthStatus } from '@/core/provider/types.js'
import type { Tool } from '@/core/tool/tool.js'

function makeModel(chat: () => Promise<ModelResponse>, modelId = 'm'): Model {
  return {
    modelId,
    providerId: 'p',
    capabilities: { toolCalling: true, streaming: true, maxTokens: 4096, contextWindow: 8192 },
    tools: [],
    chat,
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId,
      providerId: 'p',
      capabilities: { toolCalling: true, streaming: true, maxTokens: 4096, contextWindow: 8192 },
    }),
  }
}

function makeProvider(model: Model): Provider {
  return {
    providerId: 'p',
    getModel: async () => model,
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

function makeTool(name: string): Tool {
  return {
    name,
    description: '',
    parameters: { properties: {} },
    validate: () => ({ ok: true, args: {} }),
    execute: async (_args, id) => ({ toolCallId: id, output: 'ok' }),
  } as Tool
}

function makeAgent(executeFn: () => Promise<ModelResponse>, tools: Tool[] = [], name = 'a'): Agent {
  return { name, system: '', description: '', tools, execute: executeFn }
}

function makeContext(history: History): Context {
  return {
    history,
    contextManager: {
      trim: () => ({ messages: history.messages.slice() as Message[], tokens: [] }),
    },
    getWindow: () => ({ messages: history.messages.slice() as Message[], tokens: [] }),
    addAndWindow: (msg: Message, tokens: number) => {
      history.add(msg, tokens)
      return { messages: history.messages.slice() as Message[], tokens: [] }
    },
  }
}

function stubResponse(overrides: Partial<ModelResponse> = {}): ModelResponse {
  return {
    content: '',
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    finishReason: FinishReason.STOP,
    modelId: 'm',
    ...overrides,
  }
}

describe('Runtime events', () => {
  let history: History
  let emitted: Array<{ type: EventType; payload: unknown }>

  function makeEventBus(): EventBus {
    return {
      emit: (type: EventType, payload?: unknown) => {
        emitted.push({ type, payload })
      },
      on: () => ({ [Symbol.dispose]: () => {} }),
      once: () => ({ [Symbol.dispose]: () => {} }),
      off: () => {},
      removeAllListeners: () => {},
      use: () => ({ [Symbol.dispose]: () => {} }),
      getStore: () => undefined,
    }
  }

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
    emitted = []
  })

  it('emits RUNTIME_START on start()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_START))
  })

  it('emits RUNTIME_STOP on finish()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    runtime.finish()
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_STOP))
  })

  it('emits RUNTIME_STOP on stop()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    runtime.stop()
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_STOP))
  })

  it('emits AGENT_STEP, MODEL_REQUEST, MODEL_RESPONSE during step()', async () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    await runtime.step()

    assert.ok(emitted.some((e) => e.type === EventType.AGENT_STEP))
    assert.ok(emitted.some((e) => e.type === EventType.MODEL_REQUEST))
    assert.ok(emitted.some((e) => e.type === EventType.MODEL_RESPONSE))
  })

  it('emits TOOL_START, TOOL_COMPLETE when tools are called', async () => {
    const runtime = new Runtime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'bash', arguments: { cmd: 'ls' } }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'bash', arguments: { cmd: 'ls' } }],
            }),
          [makeTool('bash')],
        ),
      ],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    await runtime.step()

    assert.ok(emitted.some((e) => e.type === EventType.TOOL_START))
    assert.ok(emitted.some((e) => e.type === EventType.TOOL_COMPLETE))
    assert.ok(
      !emitted.some((e) => e.type === EventType.TOOL_ERROR),
      'should not emit TOOL_ERROR on success',
    )
  })

  it('emits TOOL_ERROR when a tool throws', async () => {
    const failingTool: Tool = {
      name: 'fail',
      description: '',
      parameters: { properties: {} },
      validate: () => ({ ok: true, args: {} }),
      execute: async () => {
        throw new Error('kaboom')
      },
    } as Tool

    const runtime = new Runtime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'fail', arguments: {} }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'fail', arguments: {} }],
            }),
          [failingTool],
        ),
      ],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'm' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    await runtime.step()

    assert.ok(emitted.some((e) => e.type === EventType.TOOL_ERROR))
  })

  it('MODEL_REQUEST payload contains modelId', async () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse(), 'llama3'))],
      [makeAgent(async () => stubResponse())],
      makeContext(history),
      history,
      makeEventBus(),
      [],
      { defaultModelId: 'llama3' },
      new InMemoryStateStore(),
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    await runtime.step()

    const req = emitted.find((e) => e.type === EventType.MODEL_REQUEST)
    assert.ok(req)
    const payload = req.payload as { modelId: string }
    assert.strictEqual(payload.modelId, 'llama3')
  })
})
