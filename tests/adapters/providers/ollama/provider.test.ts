import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Ollama } from 'ollama'
import type { TokenEstimator } from '@core/estimator/token_estimator_interface.js'
import type { ModelCapabilities } from '@core/model/types.js'
import { OllamaProvider } from '@adapters/providers/ollama/provider.js'

const defaultEstimator: TokenEstimator = { estimate: () => 1 }

function createMockClient(overrides: Partial<Record<string, unknown>>): Ollama {
  return {
    chat: (overrides.chat as Ollama['chat']) ?? (() => Promise.reject(new Error('not mocked'))),
    list: (overrides.list as Ollama['list']) ?? (() => Promise.reject(new Error('not mocked'))),
    version:
      (overrides.version as Ollama['version']) ?? (() => Promise.reject(new Error('not mocked'))),
    show: (overrides.show as Ollama['show']) ?? (() => Promise.reject(new Error('not mocked'))),
  } as unknown as Ollama
}

function createProvider(client: Ollama) {
  return new OllamaProvider('ollama', client, defaultEstimator)
}

describe('OllamaProvider', () => {
  describe('health()', () => {
    it('returns ok when server is reachable', async () => {
      const client = createMockClient({
        version: () => Promise.resolve({ version: '0.5.0' }),
      })
      const provider = createProvider(client)

      const result = await provider.health()

      assert.strictEqual(result.status, 'ok')
    })

    it('returns down when server is unreachable', async () => {
      const client = createMockClient({
        version: () => Promise.reject(new Error('Connection refused')),
      })
      const provider = createProvider(client)

      const result = await provider.health()

      assert.strictEqual(result.status, 'down')
      assert.ok(result.message)
    })
  })

  describe('listModels()', () => {
    it('returns model list from server', async () => {
      const client = createMockClient({
        list: () =>
          Promise.resolve({
            models: [
              {
                name: 'llama3:latest',
                model: 'llama3:latest',
                modified_at: new Date('2024-01-01'),
                size: 4_700_000_000,
                digest: 'abc123',
                details: {
                  parent_model: '',
                  format: 'gguf',
                  family: 'llama',
                  families: ['llama'],
                  parameter_size: '8B',
                  quantization_level: 'Q4_K_M',
                },
                expires_at: new Date('2025-01-01'),
                size_vram: 0,
              },
            ],
          }),
      })
      const provider = createProvider(client)

      const models = await provider.listModels()

      assert.strictEqual(models.length, 1)
      assert.strictEqual(models[0]!.modelId, 'llama3:latest')
      assert.strictEqual(models[0]!.providerId, 'ollama')
      assert.strictEqual(models[0]!.capabilities.toolCalling, false)
      assert.strictEqual(models[0]!.capabilities.streaming, true)
      assert.strictEqual(models[0]!.capabilities.maxTokens, 0)
      assert.strictEqual(models[0]!.capabilities.contextWindow, 0)
    })

    it('returns empty array when no models', async () => {
      const client = createMockClient({
        list: () => Promise.resolve({ models: [] }),
      })
      const provider = createProvider(client)

      const models = await provider.listModels()

      assert.deepStrictEqual(models, [])
    })
  })

  describe('getModel()', () => {
    it('creates a model instance with capabilities from Ollama', async () => {
      const client = createMockClient({
        show: () =>
          Promise.resolve({
            license: '',
            modelfile: '',
            parameters: 'num_ctx 8192',
            template: '',
            system: '',
            details: {
              parent_model: '',
              format: 'gguf',
              family: 'llama',
              families: ['llama'],
              parameter_size: '8B',
              quantization_level: 'Q4_K_M',
            },
            messages: [],
            modified_at: new Date(),
            model_info: new Map([['llama.context_length', 8192]]),
            capabilities: ['tools'],
          }),
      })
      const provider = createProvider(client)

      const model = await provider.getModel('llama3', { tools: [] })
      const m = model as unknown as { providerId: string; capabilities: ModelCapabilities }

      assert.strictEqual(model.modelId, 'llama3')
      assert.strictEqual(m.providerId, 'ollama')
      assert.strictEqual(model.capabilities.toolCalling, true)
      assert.strictEqual(model.capabilities.contextWindow, 8192)
    })

    it('falls back to defaults when show() returns limited info', async () => {
      const client = createMockClient({
        show: () =>
          Promise.resolve({
            license: '',
            modelfile: '',
            parameters: '',
            template: '',
            system: '',
            details: {
              parent_model: '',
              format: 'gguf',
              family: 'llama',
              families: ['llama'],
              parameter_size: '',
              quantization_level: '',
            },
            messages: [],
            modified_at: new Date(),
            model_info: new Map(),
            capabilities: [],
          }),
      })
      const provider = createProvider(client)

      const model = await provider.getModel('llama3', { tools: [] })

      assert.strictEqual(model.capabilities.toolCalling, false)
      assert.strictEqual(model.capabilities.maxTokens, 2048)
      assert.strictEqual(model.capabilities.contextWindow, 1_000_000)
    })
  })
})
