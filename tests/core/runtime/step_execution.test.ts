import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import { FinishReason } from '@core/model/types.js'
import { Role } from '@core/types/message_types.js'
import type { Agent } from '@core/agent/agent_interface.js'
import type { Context } from '@core/context/context.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { History } from '@core/history/history_interface.js'
import type { Message } from '@core/types/message_types.js'
import type { Provider } from '@core/provider/provider_interface.js'
import {
  makeAgent,
  makeContext,
  makeEventBus,
  makeModel,
  makeProvider,
  stubResponse,
} from '@/tests/helpers/index.js'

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
    { defaultModelId: 'm' },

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
      makeContext(history, makeEventBus()),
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
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'hi')
    await runtime.step()

    const assistantMsg = added.find((m) => m.role === Role.ASSISTANT)
    assert.ok(assistantMsg, 'expected an assistant message in history')
    assert.strictEqual(assistantMsg?.content, 'response!')
  })

  it('returns COMPLETED when structured output is valid', async () => {
    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({ content: JSON.stringify({ reasoning: 'ok', summary: 'done' }) }),
          ),
        ),
      ],
      [
        makeAgent(async () =>
          stubResponse({ content: JSON.stringify({ reasoning: 'ok', summary: 'done' }) }),
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'hi')
    const result = await runtime.step()
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    assert.strictEqual(result.shouldContinue, false)
  })

  it('retries when structured output is invalid', async () => {
    const runtime = makeRuntime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'hi')
    const result = await runtime.step()
    assert.strictEqual(result.shouldContinue, true)
    assert.strictEqual(result.stopReason, null)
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
      makeContext(history, makeEventBus()),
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
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'task')
    await runtime.step()
    await runtime.step()
    const result = runtime.finish()
    assert.strictEqual(result.usage.totalTokens, 30)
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
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )
    runtime.start('a', 'run ls')
    const result = await runtime.step()
    assert.deepStrictEqual(result.response.toolCalls, toolCalls)
  })
})
