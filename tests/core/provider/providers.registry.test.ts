import { describe, it } from 'node:test'
import assert from 'node:assert'

import { ProvidersRegistry } from '@/core/provider/providers.registry.js'
import { ProviderId } from '@/libs/providers/provider_id.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import { HealthStatus } from '@/core/provider/types.js'

function stubProvider(providerId: string): Provider {
  return {
    providerId,
    toolRegistry: new ToolRegistry(),
    getModel: async () => {
      throw new Error('not used in registry tests')
    },
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

describe('ProvidersRegistry', () => {
  it('registers a provider and retrieves it by id', () => {
    const registry = new ProvidersRegistry()
    const provider = stubProvider(ProviderId.Ollama)

    registry.register(provider)

    assert.strictEqual(registry.get(ProviderId.Ollama), provider)
  })

  it('returns undefined for an unknown provider id', () => {
    const registry = new ProvidersRegistry()

    assert.strictEqual(registry.get('unknown'), undefined)
  })

  it('getAll returns all registered providers in insertion order', () => {
    const registry = new ProvidersRegistry()
    const a = stubProvider(ProviderId.Ollama)
    const b = stubProvider('openai')

    registry.register(a).register(b)

    assert.deepStrictEqual(registry.getAll(), [a, b])
  })

  it('register returns the registry for fluent chaining', () => {
    const registry = new ProvidersRegistry()
    const result = registry.register(stubProvider(ProviderId.Ollama))

    assert.strictEqual(result, registry)
  })
})
