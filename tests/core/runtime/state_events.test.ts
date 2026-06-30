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
import { RuntimeStatus } from '@core/runtime/runtime_interfaces.js'

describe('Runtime STATE_* events', () => {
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

  function stateChanges(): Array<{ key: string; previous: unknown; next: unknown }> {
    return emitted
      .filter((e) => e.type === EventType.STATE_CHANGE)
      .map((e) => e.payload as { key: string; previous: unknown; next: unknown })
  }

  function snapshots(): Array<{ snapshot: { status: string; agentName: string | null } }> {
    return emitted
      .filter((e) => e.type === EventType.STATE_SNAPSHOT)
      .map((e) => e.payload as { snapshot: { status: string; agentName: string | null } })
  }

  beforeEach(() => {
    history = { messages: [], messageTokens: [], totalTokens: 0, length: 0, add() {}, clear() {} }
    emitted = []
  })

  it('emits STATE_CHANGE for status transition idle → running on start()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')

    const changes = stateChanges()
    assert.strictEqual(changes.length, 1)
    assert.strictEqual(changes[0]?.key, 'status')
    assert.strictEqual(changes[0]?.previous, RuntimeStatus.IDLE)
    assert.strictEqual(changes[0]?.next, RuntimeStatus.RUNNING)
  })

  it('emits STATE_SNAPSHOT after start() with running state', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')

    const snaps = snapshots()
    assert.strictEqual(snaps.length, 1)
    assert.strictEqual(snaps[0]?.snapshot.status, RuntimeStatus.RUNNING)
    assert.strictEqual(snaps[0]?.snapshot.agentName, 'planner')
  })

  it('emits STATE_SNAPSHOT before STATE_CHANGE for status on finish()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    emitted = []
    runtime.finish()

    const order = emitted.map((e) => e.type)
    const snapshotIdx = order.indexOf(EventType.STATE_SNAPSHOT)
    const changeIdx = order.indexOf(EventType.STATE_CHANGE)
    assert.ok(snapshotIdx >= 0 && changeIdx >= 0, 'both events should be present')
    assert.ok(snapshotIdx < changeIdx, 'STATE_SNAPSHOT should be emitted before STATE_CHANGE')
  })

  it('emits STATE_CHANGE for status transition running → idle on finish()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    emitted = []
    runtime.finish()

    const changes = stateChanges()
    assert.strictEqual(changes.length, 1)
    assert.strictEqual(changes[0]?.previous, RuntimeStatus.RUNNING)
    assert.strictEqual(changes[0]?.next, RuntimeStatus.IDLE)
  })

  it('emits STATE_CHANGE for status transition running → idle on stop()', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    emitted = []
    runtime.stop()

    const changes = stateChanges()
    assert.strictEqual(changes.length, 1)
    assert.strictEqual(changes[0]?.previous, RuntimeStatus.RUNNING)
    assert.strictEqual(changes[0]?.next, RuntimeStatus.IDLE)
  })

  it('emits STATE_CHANGE for status transition running → error when agent is unknown', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    emitted = []

    assert.throws(() => runtime.switchAgent('ghost', 'whatever'))

    const changes = stateChanges()
    assert.strictEqual(changes.length, 1)
    assert.strictEqual(changes[0]?.previous, RuntimeStatus.RUNNING)
    assert.strictEqual(changes[0]?.next, RuntimeStatus.ERROR)
  })

  it('does NOT emit STATE_CHANGE for agentName change (covered by AGENT_SWITCH)', () => {
    const runtime = makeRuntime(['planner', 'builder'])
    runtime.start('planner', 'task')
    emitted = []

    runtime.switchAgent('builder', 'build')

    const changes = stateChanges()
    assert.deepStrictEqual(changes, [], 'agentName changes ride on AGENT_SWITCH, not STATE_CHANGE')
  })

  it('emits STATE_SNAPSHOT after AGENT_SWITCH', () => {
    const runtime = makeRuntime(['planner', 'builder'])
    runtime.start('planner', 'task')
    emitted = []

    runtime.switchAgent('builder', 'build')

    const snaps = snapshots()
    assert.strictEqual(snaps.length, 1)
    assert.strictEqual(snaps[0]?.snapshot.status, RuntimeStatus.RUNNING)
    assert.strictEqual(snaps[0]?.snapshot.agentName, 'builder')
  })

  it('emits exactly 1 STATE_SNAPSHOT per start, 1 per switch, 1 per finish/stop', () => {
    const runtime = makeRuntime(['planner', 'builder'])
    runtime.start('planner', 'task')
    runtime.switchAgent('builder', 'build')
    runtime.finish()

    const snapTypes = emitted.filter((e) => e.type === EventType.STATE_SNAPSHOT)
    assert.strictEqual(snapTypes.length, 3, 'expected 3 snapshots: start, switch, finish')
  })

  it('never emits STATE_* events when the runtime is already idle (no state change)', () => {
    const runtime = makeRuntime(['planner'])
    runtime.start('planner', 'task')
    runtime.finish()
    emitted = []

    assert.throws(() => runtime.switchAgent('planner', 'should be rejected by state machine'))

    const stateEvents = emitted.filter(
      (e) => e.type === EventType.STATE_CHANGE || e.type === EventType.STATE_SNAPSHOT,
    )
    assert.deepStrictEqual(
      stateEvents,
      [],
      'No STATE_* events should be emitted when the state machine rejects the call (no state change occurred)',
    )
  })
})
