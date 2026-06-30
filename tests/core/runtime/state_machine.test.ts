import { describe, it } from 'node:test'
import assert from 'node:assert'
import { RuntimeStateMachine } from '@core/runtime/state_machine.js'
import { RuntimeStatus } from '@core/runtime/runtime_interfaces.js'

describe('RuntimeStateMachine', () => {
  it('starts in idle state', () => {
    const sm = new RuntimeStateMachine()
    const state = sm.getState()
    assert.strictEqual(state.status, RuntimeStatus.IDLE)
    assert.strictEqual(state.currentIteration, 0)
    assert.strictEqual(state.toolCallsExecuted, 0)
    assert.strictEqual(state.agentName, null)
    assert.strictEqual(state.task, null)
    assert.strictEqual(state.modelId, null)
    assert.strictEqual(state.startTime, null)
    assert.deepStrictEqual(state.accumulatedUsage, {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    })
  })

  it('start transitions to running', () => {
    const sm = new RuntimeStateMachine()
    sm.start('agent-a', 'do task', 'llama3')
    const state = sm.getState()
    assert.strictEqual(state.status, RuntimeStatus.RUNNING)
    assert.strictEqual(state.agentName, 'agent-a')
    assert.strictEqual(state.task, 'do task')
    assert.strictEqual(state.modelId, 'llama3')
    assert.strictEqual(state.currentIteration, 0)
    assert.ok(state.startTime !== null)
  })

  it('start without modelId leaves it null', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    assert.strictEqual(sm.getState().modelId, null)
  })

  it('start throws when not idle', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    assert.throws(() => sm.start('b', 'another'), { message: /idle/i })
  })

  it('incrementIteration increases count', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.incrementIteration()
    assert.strictEqual(sm.getState().currentIteration, 1)
    sm.incrementIteration()
    assert.strictEqual(sm.getState().currentIteration, 2)
  })

  it('incrementIteration throws when not running', () => {
    const sm = new RuntimeStateMachine()
    assert.throws(() => sm.incrementIteration(), { message: /running/i })
  })

  it('accumulateUsage adds to totals', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.accumulateUsage(10, 5, 15)
    sm.accumulateUsage(20, 10, 30)
    const usage = sm.getState().accumulatedUsage
    assert.strictEqual(usage.promptTokens, 30)
    assert.strictEqual(usage.completionTokens, 15)
    assert.strictEqual(usage.totalTokens, 45)
  })

  it('addToolCalls increments count', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.addToolCalls(3)
    assert.strictEqual(sm.getState().toolCallsExecuted, 3)
  })

  it('setError transitions to error', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.setError()
    assert.strictEqual(sm.getState().status, RuntimeStatus.ERROR)
  })

  it('setIdle transitions to idle', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.setIdle()
    assert.strictEqual(sm.getState().status, RuntimeStatus.IDLE)
  })

  it('getState returns a copy (immutable)', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    const state = sm.getState()
    state.currentIteration = 999
    assert.strictEqual(sm.getState().currentIteration, 0)
  })

  it('setPaused transitions from running to paused', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.setPaused()
    assert.strictEqual(sm.getState().status, RuntimeStatus.PAUSED)
    assert.strictEqual(sm.isPaused(), true)
  })

  it('setPaused throws when not running', () => {
    const sm = new RuntimeStateMachine()
    assert.throws(() => sm.setPaused(), { message: /running/i })
  })

  it('setRunning transitions from paused to running', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    sm.setPaused()
    sm.setRunning()
    assert.strictEqual(sm.getState().status, RuntimeStatus.RUNNING)
    assert.strictEqual(sm.isPaused(), false)
  })

  it('setRunning throws when not paused', () => {
    const sm = new RuntimeStateMachine()
    sm.start('a', 'task')
    assert.throws(() => sm.setRunning(), { message: /paused/i })
  })
})
