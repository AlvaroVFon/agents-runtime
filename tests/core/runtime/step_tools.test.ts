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
  makeTool,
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

describe('step() — tool execution', () => {
  let history: History

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
  })

  it('executes a single tool call and adds result to history', async () => {
    const added: Message[] = []
    history.add = (msg: Message) => {
      added.push(msg)
    }

    const bashTool = makeTool('bash', async (_args, id) => ({ toolCallId: id, output: 'done' }))

    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 'tc1', name: 'bash', arguments: { command: 'ls' } }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 'tc1', name: 'bash', arguments: { command: 'ls' } }],
            }),
          { tools: [bashTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'run ls')
    const result = await runtime.step()

    assert.strictEqual(result.toolResults.length, 1)
    const tr0 = result.toolResults[0]
    assert.ok(tr0)
    assert.strictEqual(tr0.toolCallId, 'tc1')
    assert.strictEqual(tr0.output, 'done')
    assert.strictEqual(result.shouldContinue, true)

    const toolMsg = added.find((m) => m.role === Role.TOOL)
    assert.ok(toolMsg)
    assert.strictEqual(toolMsg.toolCallId, 'tc1')
  })

  it('executes multiple tool calls in parallel', async () => {
    let concurrent = 0
    let maxConcurrent = 0

    const slowTool = makeTool('slow', async (_args, id) => {
      concurrent++
      maxConcurrent = Math.max(maxConcurrent, concurrent)
      await new Promise((r) => setTimeout(r, 20))
      concurrent--
      return { toolCallId: id, output: 'done' }
    })

    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [
                { id: 't1', name: 'slow', arguments: {} },
                { id: 't2', name: 'slow', arguments: {} },
                { id: 't3', name: 'slow', arguments: {} },
              ],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [
                { id: 't1', name: 'slow', arguments: {} },
                { id: 't2', name: 'slow', arguments: {} },
                { id: 't3', name: 'slow', arguments: {} },
              ],
            }),
          { tools: [slowTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'task')
    const result = await runtime.step()

    assert.strictEqual(result.toolResults.length, 3)
    assert.ok(
      maxConcurrent >= 2,
      `expected parallel execution, max concurrent was ${maxConcurrent}`,
    )
  })

  it('handles unknown tool gracefully — returns error, does not crash', async () => {
    const added: Message[] = []
    history.add = (msg: Message) => {
      added.push(msg)
    }

    const availableTool = makeTool('safe_tool')

    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'unknown_tool', arguments: {} }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 't1', name: 'unknown_tool', arguments: {} }],
            }),
          { tools: [availableTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'task')
    const result = await runtime.step()

    assert.strictEqual(result.toolResults.length, 1)
    const tr0 = result.toolResults[0]
    assert.ok(tr0)
    assert.ok(tr0.output.includes('not found'))
    assert.strictEqual(result.shouldContinue, true)
  })

  it('handles tool execution error gracefully', async () => {
    const failingTool = makeTool('fail', async (_args, _id) => {
      throw new Error('permission denied')
    })

    const runtime = makeRuntime(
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
          { tools: [failingTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'task')
    const result = await runtime.step()

    assert.strictEqual(result.toolResults.length, 1)
    const tr1 = result.toolResults[0]
    assert.ok(tr1)
    assert.ok(tr1.output.includes('permission denied'))
    assert.strictEqual(result.shouldContinue, true)
  })

  it('tracks toolCallsExecuted in state', async () => {
    const bashTool = makeTool('bash')

    const runtime = makeRuntime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [
                { id: 't1', name: 'bash', arguments: {} },
                { id: 't2', name: 'bash', arguments: {} },
              ],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [
                { id: 't1', name: 'bash', arguments: {} },
                { id: 't2', name: 'bash', arguments: {} },
              ],
            }),
          { tools: [bashTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
    )

    runtime.start('a', 'task')
    await runtime.step()
    assert.strictEqual(runtime.finish().toolCallsExecuted, 2)
  })

  describe('max iterations guard', () => {
    it('stops with max_iterations when limit reached', async () => {
      const valid = JSON.stringify({ reasoning: 'ok', summary: 'done' })
      const runtime = new Runtime(
        [makeProvider(makeModel(async () => stubResponse({ content: valid })))],
        [makeAgent(async () => stubResponse({ content: valid }))],
        makeContext(history, makeEventBus()),
        history,
        makeEventBus(),
        { defaultModelId: 'm', maxIterations: 2 },

        new ExecutionContext({ defaultModelId: 'm' }),
      )

      runtime.start('a', 'task')
      const step1 = await runtime.step()
      assert.strictEqual(step1.stopReason, StopReason.COMPLETED)
      assert.strictEqual(step1.iteration, 1)

      const step2 = await runtime.step()
      assert.strictEqual(step2.stopReason, StopReason.MAX_ITERATIONS)
      assert.strictEqual(step2.shouldContinue, false)
      assert.strictEqual(step2.iteration, 2)
    })

    it('default max iterations is 25', async () => {
      const runtime = new Runtime(
        [makeProvider(makeModel(async () => stubResponse({ finishReason: FinishReason.STOP })))],
        [makeAgent(async () => stubResponse({ finishReason: FinishReason.STOP }))],
        makeContext(history, makeEventBus()),
        history,
        makeEventBus(),
        { defaultModelId: 'm' },

        new ExecutionContext({ defaultModelId: 'm' }),
      )

      runtime.start('a', 'task')
      for (let i = 0; i < 24; i++) {
        const r = await runtime.step()
        assert.notStrictEqual(
          r.stopReason,
          StopReason.MAX_ITERATIONS,
          `unexpected max_iterations at step ${i + 1}`,
        )
      }
      const last = await runtime.step()
      assert.strictEqual(last.stopReason, StopReason.MAX_ITERATIONS)
      assert.strictEqual(last.iteration, 25)
    })
  })

  it('toolCalls take priority over finishReason for shouldContinue', async () => {
    const runtime = new Runtime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.STOP,
              toolCalls: [{ id: 't1', name: 'bash', arguments: {} }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.STOP,
              toolCalls: [{ id: 't1', name: 'bash', arguments: {} }],
            }),
          { tools: [makeTool('bash')] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )

    runtime.start('a', 'task')
    const result = await runtime.step()
    assert.strictEqual(result.shouldContinue, true)
  })

  it('propagates abortSignal to tool execute and surfaces a cancellation result', async () => {
    const observed: { aborted: boolean; gotSignal: boolean } = { aborted: false, gotSignal: false }

    const executionContext = new ExecutionContext({ defaultModelId: 'm' })

    const blockingTool = makeTool('blocking', async (_args, _id, signal) => {
      observed.gotSignal = signal !== undefined
      if (signal) {
        await new Promise<void>((resolve) => {
          if (signal.aborted) return resolve()
          signal.addEventListener('abort', () => resolve(), { once: true })
        })
        observed.aborted = signal.aborted
      }
      return { toolCallId: 'tc1', output: 'finished' }
    })

    const runtime = new Runtime(
      [
        makeProvider(
          makeModel(async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 'tc1', name: 'blocking', arguments: {} }],
            }),
          ),
        ),
      ],
      [
        makeAgent(
          async () =>
            stubResponse({
              finishReason: FinishReason.TOOL_CALLS,
              toolCalls: [{ id: 'tc1', name: 'blocking', arguments: {} }],
            }),
          { tools: [blockingTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeEventBus(),
      { defaultModelId: 'm' },
      executionContext,
    )

    runtime.start('a', 'task')
    const stepPromise = runtime.step()
    setTimeout(() => executionContext.cancel(), 20)
    await stepPromise

    assert.strictEqual(observed.gotSignal, true, 'tool should receive an AbortSignal')
    assert.strictEqual(observed.aborted, true, 'signal should be aborted by cancel()')
  })
})
