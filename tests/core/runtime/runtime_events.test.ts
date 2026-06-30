import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { EventType } from '@core/events/types.js'
import type { History } from '@core/history/history_interface.js'
import { FinishReason } from '@core/model/types.js'
import type { Tool } from '@core/tool/tool_interface.js'
import {
  makeAgent,
  makeContext,
  makeEventBus,
  makeModel,
  makeProvider,
  makeTool,
  stubResponse,
} from '@/tests/helpers/index.js'

describe('Runtime events', () => {
  let history: History
  let emitted: Array<{ type: EventType; payload: unknown }>

  function makeCapturingEventBus(): ReturnType<typeof makeEventBus> {
    return makeEventBus({
      onEmit: (type, payload) => {
        emitted.push({ type: type as EventType, payload })
      },
    })
  }

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
    emitted = []
  })

  it('emits RUNTIME_START on start()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_START))
  })

  it('emits RUNTIME_STOP on finish()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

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
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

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
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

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
          { tools: [makeTool('bash')] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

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
      safe: (args: unknown) => ({ ok: true, args }),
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
          { tools: [failingTool] },
        ),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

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
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'llama3' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    await runtime.step()

    const req = emitted.find((e) => e.type === EventType.MODEL_REQUEST)
    assert.ok(req)
    const payload = req.payload as { modelId: string }
    assert.strictEqual(payload.modelId, 'llama3')
  })

  it('emits AGENT_ERROR and rethrows when agent.execute throws', async () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [
        makeAgent(async () => {
          throw new Error('agent-explode')
        }),
      ],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')

    await assert.rejects(runtime.step(), /agent-explode/)

    const errEvent = emitted.find((e) => e.type === EventType.AGENT_ERROR)
    assert.ok(errEvent, 'AGENT_ERROR not emitted')
    const payload = errEvent.payload as { sessionId: string; error: Error }
    assert.ok(payload.sessionId)
    assert.strictEqual(payload.error.message, 'agent-explode')
  })

  it('emits RUNTIME_ERROR when switchAgent fails to find the agent', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')

    assert.throws(() => runtime.switchAgent('missing', 'task'), /not found/)

    const err = emitted.find((e) => e.type === EventType.RUNTIME_ERROR)
    assert.ok(err, 'RUNTIME_ERROR not emitted')
    const payload = err.payload as { error: Error }
    assert.match(payload.error.message, /missing/)
  })

  it('emits RUNTIME_STATUS on every status transition', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')
    runtime.finish()

    const statuses = emitted
      .filter((e) => e.type === EventType.RUNTIME_STATUS)
      .map((e) => (e.payload as { status: string }).status)
    assert.deepStrictEqual(statuses, ['running', 'idle'])
  })

  it('emits RUNTIME_PAUSE and RUNTIME_RESUME across pause/resume()', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('a', 'task')

    runtime.pause()
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_PAUSE))

    runtime.resume()
    assert.ok(emitted.some((e) => e.type === EventType.RUNTIME_RESUME))
  })

  it('pause() throws when not running; resume() throws when not paused', () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse())],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },

      new ExecutionContext({ defaultModelId: 'm' }),
    )

    assert.throws(() => runtime.pause(), /not running/)
    assert.throws(() => runtime.resume(), /not paused/)

    runtime.start('a', 'task')
    assert.throws(() => runtime.resume(), /not paused/)
  })
})
