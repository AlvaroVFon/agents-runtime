import { describe, it } from 'node:test'
import assert from 'node:assert'

import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import { OutputKind } from '@core/agent/agent_types.js'
import type { OutputStrategy } from '@core/agent/output_strategy_interface.js'

function stubStrategy(): OutputStrategy {
  return {
    validate: () => [],
    formatInstructions: () => '',
  }
}

describe('OutputStrategiesRegistry', () => {
  it('pre-registers strategies for all output kinds', () => {
    const registry = new OutputStrategiesRegistry()

    assert.ok(registry.get(OutputKind.PLAN))
    assert.ok(registry.get(OutputKind.REVIEW))
    assert.ok(registry.get(OutputKind.GENERAL))
    assert.ok(registry.get(OutputKind.ROUTE))
    assert.ok(registry.get(OutputKind.ORCHESTRATE))
  })

  it('registers a strategy and retrieves it by kind', () => {
    const registry = new OutputStrategiesRegistry()
    const custom = stubStrategy()

    registry.register(OutputKind.PLAN, custom)

    assert.strictEqual(registry.get(OutputKind.PLAN), custom)
  })

  it('returns undefined for an unknown kind', () => {
    const registry = new OutputStrategiesRegistry()

    assert.strictEqual((registry as any).get('nonexistent'), undefined)
  })

  it('getAll returns all registered strategies in insertion order', () => {
    const registry = new OutputStrategiesRegistry()

    const all = registry.getAll()

    assert.strictEqual(all.length, 5)
  })

  it('register returns the registry for fluent chaining', () => {
    const registry = new OutputStrategiesRegistry()
    const result = registry.register(OutputKind.PLAN, stubStrategy())

    assert.strictEqual(result, registry)
  })

  it('overwrites a strategy when re-registered with the same kind', () => {
    const registry = new OutputStrategiesRegistry()
    const custom = stubStrategy()

    registry.register(OutputKind.PLAN, custom)

    assert.strictEqual(registry.get(OutputKind.PLAN), custom)
    assert.strictEqual(registry.getAll().length, 5)
  })

  it('RouteOutputStrategy validates required fields', () => {
    const registry = new OutputStrategiesRegistry()
    const strategy = registry.get(OutputKind.ROUTE)!

    assert.deepStrictEqual(strategy.validate({}), [
      'classification (string)',
      'targetAgent (string)',
      'output (string)',
    ])

    assert.deepStrictEqual(
      strategy.validate({
        classification: 'security',
        targetAgent: 'reviewer',
        output: 'result',
      }),
      [],
    )
  })

  it('OrchestrateOutputStrategy validates required fields', () => {
    const registry = new OutputStrategiesRegistry()
    const strategy = registry.get(OutputKind.ORCHESTRATE)!

    assert.deepStrictEqual(strategy.validate({}), [
      'subtasks (non-empty array)',
      'synthesis (string)',
    ])

    assert.deepStrictEqual(
      strategy.validate({
        subtasks: [{ agent: 'builder', task: 'impl', output: 'done' }],
        synthesis: 'all done',
      }),
      [],
    )
  })
})
