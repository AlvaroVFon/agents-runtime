import OpenAI from 'openai'
import type { Model } from '@core/model/model_interface.js'
import { knownCapabilities } from '@core/model/known_capabilities.js'
import type { ModelInfo } from '@core/model/types.js'
import type { GetModelConfig, Provider } from '@core/provider/provider_interface.js'
import { HealthStatus, type ProviderHealth } from '@core/provider/types.js'
import type { TokenEstimator } from '@core/estimator/token_estimator_interface.js'
import { OpenAIModel } from './model.js'

export class OpenAIProvider implements Provider {
  constructor(
    public readonly providerId: string,
    private readonly client: OpenAI,
    private readonly tokenEstimator: TokenEstimator,
  ) {}

  async getModel(modelId: string, config: GetModelConfig): Promise<Model> {
    return new OpenAIModel(
      modelId,
      this.client,
      knownCapabilities(modelId),
      config.tools,
      this.tokenEstimator,
    )
  }

  async listModels(): Promise<ModelInfo[]> {
    const response = await this.client.models.list()
    return response.data.map((m) => ({
      modelId: m.id,
      providerId: this.providerId,
      capabilities: knownCapabilities(m.id),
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
}
