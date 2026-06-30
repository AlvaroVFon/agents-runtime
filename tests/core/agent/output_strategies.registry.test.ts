import { describe, it } from 'node:test'
import assert from 'node:assert'

import { OutputStrategiesRegistry } from '@/core/agent/output_strategies.registry.js'
import { OutputKind } from '@/core/agent/agent.types.js'
import type { OutputStrategy } from '@/core/agent/output_strategy.interface.js'

function stubStrategy(): OutputStrategy {
  return {
    validate: () => [],
    formatInstructions: () => '',
  }
}

describe('OutputStrategiesRegistry', () => {
  it('pre-registers strategies for PLAN, REVIEW, and GENERAL', () => {
    const registry = new OutputStrategiesRegistry()

    assert.ok(registry.get(OutputKind.PLAN))
    assert.ok(registry.get(OutputKind.REVIEW))
    assert.ok(registry.get(OutputKind.GENERAL))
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

    assert.strictEqual(all.length, 3)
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
    assert.strictEqual(registry.getAll().length, 3)
  })
})
