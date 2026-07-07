import { describe, it } from 'node:test'
import assert from 'node:assert'

import { AgentsRegistry } from '@core/agent/agents_registry.js'
import { AgentName, OutputKind } from '@core/agent/agent_types.js'
import type { Agent } from '@core/agent/agent_interface.js'
import { FinishReason, type ModelResponse } from '@core/model/types.js'

function stubAgent(name: string): Agent {
  return {
    name,
    system: 'sys',
    description: 'desc',
    tools: [],
    outputKind: OutputKind.GENERAL,
    execute: async () => {
      const response: ModelResponse = {
        content: 'ok',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        finishReason: FinishReason.STOP,
        modelId: 'mock',
      }
      return { kind: 'tool_calls', toolCalls: [], response }
    },
  }
}

describe('AgentsRegistry', () => {
  it('registers an agent and retrieves it by name', () => {
    const registry = new AgentsRegistry()
    const agent = stubAgent(AgentName.PLANNER)

    registry.register(agent)

    assert.strictEqual(registry.get(AgentName.PLANNER), agent)
  })

  it('returns undefined for an unknown agent name', () => {
    const registry = new AgentsRegistry()

    assert.strictEqual(registry.get('nonexistent'), undefined)
  })

  it('getAll returns all registered agents in insertion order', () => {
    const registry = new AgentsRegistry()
    const a = stubAgent(AgentName.PLANNER)
    const b = stubAgent(AgentName.BUILDER)

    registry.register(a).register(b)

    assert.deepStrictEqual(registry.getAll(), [a, b])
  })

  it('register returns the registry for fluent chaining', () => {
    const registry = new AgentsRegistry()
    const result = registry.register(stubAgent(AgentName.EXPLORER))

    assert.strictEqual(result, registry)
  })

  it('overwrites an agent when re-registered with the same name', () => {
    const registry = new AgentsRegistry()
    const first = stubAgent(AgentName.PLANNER)
    const second = stubAgent(AgentName.PLANNER)

    registry.register(first)
    registry.register(second)

    assert.strictEqual(registry.get(AgentName.PLANNER), second)
    assert.strictEqual(registry.getAll().length, 1)
  })
})
