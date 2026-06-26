import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@/core/runtime/execution_context.js'
import { Runtime } from '@/core/runtime/runtime.js'
import { InMemoryStateStore } from '@/adapters/state/in_memory_store.js'
import { StopReason } from '@/core/runtime/runtime.interfaces.js'
import { FinishReason } from '@/core/model/types.js'
import { HealthStatus } from '@/core/provider/types.js'
import { Role } from '@/core/types/message.js'
import type { Agent } from '@/core/agent/agent.js'
import type { Context } from '@/core/context/context.js'
import type { EventBus } from '@/core/events/event_bus.interface.js'
import type { History } from '@/core/history/history.js'
import type { Message } from '@/core/types/message.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelResponse } from '@/core/model/types.js'
import type { Provider } from '@/core/provider/provider.interface.js'

function makeModel(chat: (messages: Message[]) => Promise<ModelResponse>, modelId = 'm'): Model {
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

function makeAgent(
  execute: (messages: Message[], model: Model) => Promise<ModelResponse>,
  name = 'a',
): Agent {
  return { name, system: 'sys', description: '', tools: [], execute }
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

function makeEventBus(): EventBus {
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

function stubResponse(overrides: Partial<ModelResponse> = {}): ModelResponse {
  return {
    content: 'hello',
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    finishReason: FinishReason.STOP,
    modelId: 'm',
    ...overrides,
  }
}

function makeRuntime(
  providers: Provider[],
  agents: Agent[],
  context: Context,
  history: History,
  eventBus: EventBus,
): Runtime {
  return new Runtime(
    providers,
    agents,
    context,
    history,
    eventBus,
    [],
    { defaultModelId: 'm' },
    new InMemoryStateStore(),
    new ExecutionContext({ defaultModelId: 'm' }),
  )
}

describe('step() — core execution', () => {
  let history: History
  let capturedMessages: Message[] | null

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
    capturedMessages = null
  })

  it('passes context window messages to agent.execute', async () => {
    history = {
      messages: [{ role: Role.USER, content: 'task' }],
      messageTokens: [5],
      totalTokens: 5,
      length: 1,
      add(msg: Message) {
        ;(this.messages as Message[]).push(msg)
      },
      clear() {
        ;(this.messages as Message[]).length = 0
      },
    }

    const agent = makeAgent(async (msgs) => {
      capturedMessages = msgs
      return stubResponse()
    })

    const runtime = makeRuntime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [agent],
      makeContext(history),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'task')
    await runtime.step()

    assert.ok(capturedMessages !== null)
    assert.ok(capturedMessages.length >= 1)
  })

  it('adds assistant message to history after agent.execute', async () => {
    const added: Message[] = []
    history.add = (msg: Message) => {
      added.push(msg)
    }

    const model = makeModel(async () =>
      stubResponse({ content: 'response!', finishReason: FinishReason.STOP }),
    )
    const runtime = makeRuntime(
      [makeProvider(model)],
      [
        makeAgent(async () =>
          stubResponse({ content: 'response!', finishReason: FinishReason.STOP }),
        ),
      ],
      makeContext(history),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'hi')
    await runtime.step()

    const assistantMsg = added.find((m) => m.role === Role.ASSISTANT)
    assert.ok(assistantMsg, 'expected an assistant message in history')
    assert.strictEqual(assistantMsg?.content, 'response!')
  })

  it('maps finishReason "stop" to stopReason "completed"', async () => {
    const runtime = makeRuntime(
      [makeProvider(makeModel(async () => stubResponse({ finishReason: FinishReason.STOP })))],
      [makeAgent(async () => stubResponse({ finishReason: FinishReason.STOP }))],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'hi')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('maps finishReason "length" to stopReason "max_tokens"', async () => {
    const runtime = makeRuntime(
      [makeProvider(makeModel(async () => stubResponse({ finishReason: FinishReason.LENGTH })))],
      [makeAgent(async () => stubResponse({ finishReason: FinishReason.LENGTH }))],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'hi')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.MAX_TOKENS)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('maps finishReason "error" to stopReason "error"', async () => {
    const runtime = makeRuntime(
      [makeProvider(makeModel(async () => stubResponse({ finishReason: FinishReason.ERROR })))],
      [makeAgent(async () => stubResponse({ finishReason: FinishReason.ERROR }))],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'hi')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.ERROR)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('sets shouldContinue=true when toolCalls are present', async () => {
    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 'tc1', name: 'read_file', arguments: { path: '/tmp/x' } }],
            }),
          ),
        ),
      ],
      [
        makeAgent(async () =>
          stubResponse({
            finishReason: FinishReason.TOOL_CALLS,
            toolCalls: [{ id: 'tc1', name: 'read_file', arguments: { path: '/tmp/x' } }],
          }),
        ),
      ],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'read something')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, null)
    assert.strictEqual(result.shouldContinue, true)
    assert.strictEqual(result.response.toolCalls?.length, 1)
  })

  it('accumulates usage tokens across steps', async () => {
    const model = makeModel(async () => {
      return stubResponse({ usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } })
    })
    const runtime = makeRuntime(
      [makeProvider(model)],
      [
        makeAgent(async () =>
          stubResponse({ usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 } }),
        ),
      ],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'task')
    await runtime.step()
    await runtime.step()
    const state = runtime.getState()
    assert.strictEqual(state.accumulatedUsage.totalTokens, 30)
  })

  it('returns assistant toolCalls in StepResult.response', async () => {
    const toolCalls = [{ id: 't1', name: 'bash', arguments: { command: 'ls' } }]
    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () => stubResponse({ finishReason: FinishReason.TOOL_CALLS, toolCalls })),
        ),
      ],
      [makeAgent(async () => stubResponse({ finishReason: FinishReason.TOOL_CALLS, toolCalls }))],
      makeContext(history),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'run ls')
    const result = await runtime.step()
    assert.deepStrictEqual(result.response.toolCalls, toolCalls)
  })
})
