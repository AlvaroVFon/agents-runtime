import { describe, it, mock } from 'node:test'
import assert from 'node:assert'

import type { TokenEstimator } from '@core/estimator/token_estimator_interface.js'
import { OpenAIProvider } from '@adapters/providers/openai/provider.js'
import { ProviderId } from '@core/provider/provider_id.js'
import { HealthStatus } from '@core/provider/types.js'
import type { Tool } from '@core/tool/tool_interface.js'

const defaultEstimator: TokenEstimator = { estimate: () => 1 }

function createMockClient(overrides?: {
  list?: ReturnType<typeof mock.fn>
  retrieve?: ReturnType<typeof mock.fn>
}): Record<string, unknown> {
  return {
    chat: { completions: {} },
    models: {
      list: overrides?.list ?? mock.fn(() => Promise.resolve({ data: [] })),
      retrieve:
        overrides?.retrieve ??
        mock.fn(() =>
          Promise.resolve({ id: 'gpt-4', created: 1, owned_by: 'openai', object: 'model' }),
        ),
    },
  }
}

describe('OpenAIProvider', () => {
  describe('health()', () => {
    it('returns OK when models endpoint responds', async () => {
      const client = createMockClient({
        list: mock.fn(() => Promise.resolve({ data: [] })),
      })
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const health = await provider.health()
      assert.strictEqual(health.status, HealthStatus.OK)
    })

    it('returns DOWN on error', async () => {
      const client = createMockClient({
        list: mock.fn(() => Promise.reject(new Error('Network error'))),
      })
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const health = await provider.health()
      assert.strictEqual(health.status, HealthStatus.DOWN)
      assert.ok(health.message)
    })
  })

  describe('listModels()', () => {
    it('returns model list', async () => {
      const client = createMockClient({
        list: mock.fn(() =>
          Promise.resolve({
            data: [
              { id: 'gpt-4', object: 'model', created: 1687882411, owned_by: 'openai' },
              { id: 'gpt-4-turbo', object: 'model', created: 1687882410, owned_by: 'openai' },
            ],
          }),
        ),
      })
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const models = await provider.listModels()
      assert.strictEqual(models.length, 2)
      assert.strictEqual(models[0]!.modelId, 'gpt-4')
      assert.strictEqual(models[1]!.modelId, 'gpt-4-turbo')
    })

    it('returns empty list when no models', async () => {
      const client = createMockClient({
        list: mock.fn(() => Promise.resolve({ data: [] })),
      })
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const models = await provider.listModels()
      assert.deepStrictEqual(models, [])
    })
  })

  describe('getModel()', () => {
    it('returns an OpenAIModel instance', async () => {
      const client = createMockClient()
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const model = await provider.getModel('gpt-4', { tools: [] })
      assert.strictEqual(model.modelId, 'gpt-4')
      assert.strictEqual((model as unknown as { providerId: string }).providerId, 'openai')
      assert.ok(model.capabilities.toolCalling)
      assert.ok(model.capabilities.streaming)
    })

    it('accepts tools in config', async () => {
      const client = createMockClient()
      const provider = new OpenAIProvider(ProviderId.OpenAI, client as never, defaultEstimator)
      const stubTool = {
        name: 'ping',
        description: '',
        parameters: { properties: {} },
      } as unknown as Tool

      const model = await provider.getModel('gpt-4', { tools: [stubTool] })
      const m = model as unknown as { tools: Tool[] }
      assert.strictEqual(m.tools.length, 1)
      assert.strictEqual(m.tools[0]!.name, 'ping')
    })
  })
})
