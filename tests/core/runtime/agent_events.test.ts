import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { EventType } from '@core/events/types.js'
import type { History } from '@core/history/history_interface.js'
import {
  makeAgent,
  makeContext,
  makeEventBus,
  makeModel,
  makeProvider,
  stubResponse,
} from '@/tests/helpers/index.js'

describe('Runtime AGENT_* events', () => {
  let history: History
  let emitted: Array<{ type: EventType; payload: unknown }>

  function makeCapturingEventBus(): ReturnType<typeof makeEventBus> {
    return makeEventBus({
      onEmit: (type, payload) => {
        emitted.push({ type: type as EventType, payload })
      },
    })
  }

  function makeRuntime(agentNames: string[]): Runtime {
    const agents = agentNames.map((name) => makeAgent(async () => stubResponse(), { name }))
    return new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      agents,
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },
      new ExecutionContext({ defaultModelId: 'm' }),
    )
  }

  function findEvent(type: EventType): { type: EventType; payload: unknown } | undefined {
    return emitted.find((e) => e.type === type)
  }

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
    emitted = []
  })

  it('emits AGENT_START with agentName and task on start()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'plan this')

    const event = findEvent(EventType.AGENT_START)
    assert.ok(event, 'AGENT_START should be emitted')
    const payload = event.payload as { sessionId: string; agentName: string; task: string }
    assert.strictEqual(payload.agentName, 'planner')
    assert.strictEqual(payload.task, 'plan this')
    assert.ok(payload.sessionId)
  })

  it('emits AGENT_START after RUNTIME_START', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')

    const startIndex = emitted.findIndex((e) => e.type === EventType.RUNTIME_START)
    const agentIndex = emitted.findIndex((e) => e.type === EventType.AGENT_START)
    assert.ok(startIndex >= 0)
    assert.ok(agentIndex > startIndex, 'AGENT_START must come after RUNTIME_START')
  })

  it('emits AGENT_COMPLETE with totalSteps and stopReason on finish()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    runtime.finish()

    const event = findEvent(EventType.AGENT_COMPLETE)
    assert.ok(event, 'AGENT_COMPLETE should be emitted')
    const payload = event.payload as {
      sessionId: string
      agentName: string
      totalSteps: number
      stopReason: string
    }
    assert.strictEqual(payload.agentName, 'planner')
    assert.strictEqual(payload.stopReason, 'completed')
    assert.strictEqual(payload.totalSteps, 0)
    assert.ok(payload.sessionId)
  })

  it('emits AGENT_COMPLETE with stopReason "cancelled" on stop()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    runtime.stop()

    const event = findEvent(EventType.AGENT_COMPLETE)
    assert.ok(event)
    const payload = event.payload as { stopReason: string }
    assert.strictEqual(payload.stopReason, 'cancelled')
  })

  it('emits AGENT_COMPLETE before RUNTIME_STOP', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    runtime.finish()

    const completeIndex = emitted.findIndex((e) => e.type === EventType.AGENT_COMPLETE)
    const stopIndex = emitted.findIndex((e) => e.type === EventType.RUNTIME_STOP)
    assert.ok(completeIndex >= 0)
    assert.ok(stopIndex > completeIndex, 'RUNTIME_STOP must come after AGENT_COMPLETE')
  })

  it('emits AGENT_SWITCH with from/to/task on switchAgent()', () => {
    const runtime = makeRuntime(['planner', 'builder'])
    runtime.start('planner', 'plan this')
    runtime.switchAgent('builder', 'build this')

    const event = findEvent(EventType.AGENT_SWITCH)
    assert.ok(event, 'AGENT_SWITCH should be emitted')
    const payload = event.payload as {
      sessionId: string
      from: string
      to: string
      task: string
    }
    assert.strictEqual(payload.from, 'planner')
    assert.strictEqual(payload.to, 'builder')
    assert.strictEqual(payload.task, 'build this')
    assert.ok(payload.sessionId)
  })

  it('does not emit AGENT_SWITCH when switchAgent fails (unknown agent)', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')

    assert.throws(() => runtime.switchAgent('ghost', 'whatever'))
    assert.strictEqual(findEvent(EventType.AGENT_SWITCH), undefined)
  })

  it('AGENT_STEP payload includes agentName after switchAgent', async () => {
    const runtime = new Runtime(
      [makeProvider(makeModel(async () => stubResponse()))],
      [makeAgent(async () => stubResponse(), { name: 'planner' })],
      makeContext(history, makeEventBus()),
      history,
      makeCapturingEventBus(),
      { defaultModelId: 'm' },
      new ExecutionContext({ defaultModelId: 'm' }),
    )
    runtime.start('planner', 'task')
    await runtime.step()

    const stepEvent = emitted.find((e) => e.type === EventType.AGENT_STEP)
    assert.ok(stepEvent)
    const payload = stepEvent.payload as { agentName: string }
    assert.strictEqual(payload.agentName, 'planner')
  })

  it('runtime never emits WORKFLOW_* events', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    runtime.finish()

    const workflowEvents = emitted.filter((e) => e.type.startsWith('workflow:'))
    assert.deepStrictEqual(workflowEvents, [], 'Runtime must not emit WORKFLOW_* events')
  })
})
