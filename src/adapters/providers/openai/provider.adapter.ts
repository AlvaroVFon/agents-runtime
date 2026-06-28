import OpenAI from 'openai'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelCapabilities, ModelInfo } from '@/core/model/types.js'
import type { GetModelConfig, Provider } from '@/core/provider/provider.interface.js'
import { HealthStatus, type ProviderHealth } from '@/core/provider/types.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import { OpenAIModel } from './model.adapter.js'
import { getCapabilitiesFallback } from './model_capabilities.js'

export class OpenAIProvider implements Provider {
  constructor(
    public readonly providerId: string,
    private readonly client: OpenAI,
    private readonly tokenEstimator: TokenEstimator,
  ) {}

  async getModel(modelId: string, config: GetModelConfig): Promise<Model> {
    const capabilities = await this.fetchCapabilities(modelId)
    return new OpenAIModel(modelId, this.client, capabilities, config.tools, this.tokenEstimator)
  }

  async listModels(): Promise<ModelInfo[]> {
    const response = await this.client.models.list()
    return response.data.map((m) => ({
      modelId: m.id,
      providerId: this.providerId,
      capabilities: {
        toolCalling: false,
        streaming: true,
        maxTokens: 0,
        contextWindow: 0,
      },
      metadata: { ownedBy: m.owned_by, created: m.created },
    }))
  }

  async health(): Promise<ProviderHealth> {
    try {
      await this.client.models.list({ timeout: 5000 })
      return { status: HealthStatus.OK }
    } catch (error) {
      return {
        status: HealthStatus.DOWN,
        message: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  private async fetchCapabilities(modelId: string): Promise<ModelCapabilities> {
    try {
      await this.client.models.retrieve(modelId)
    } catch {
      // ignore
    }

    return getCapabilitiesFallback(modelId)
  }
}
