import type { Ollama, ModelResponse as OllamaModelResponse, ShowResponse } from 'ollama'
import type { TokenEstimator } from '@core/estimator/token_estimator_interface.js'
import { knownCapabilities } from '@core/model/known_capabilities.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelCapabilities, ModelInfo } from '@core/model/types.js'
import type { GetModelConfig, Provider } from '@core/provider/provider_interface.js'
import { HealthStatus, type ProviderHealth } from '@core/provider/types.js'
import { OllamaModel } from './model.js'

export class OllamaProvider implements Provider {
  constructor(
    public readonly providerId: string,
    private readonly client: Ollama,
    private readonly tokenEstimator: TokenEstimator,
  ) {}

  async getModel(modelId: string, config: GetModelConfig): Promise<Model> {
    const info = await this.client.show({ model: modelId })
    const capabilities = this.parseCapabilities(info, modelId)
    return new OllamaModel(modelId, this.client, capabilities, config.tools, this.tokenEstimator)
  }

  async listModels(): Promise<ModelInfo[]> {
    const response = await this.client.list()
    return (response.models ?? []).map((m) => this.toModelInfo(m))
  }

  async health(): Promise<ProviderHealth> {
    try {
      await this.client.version()
      return { status: HealthStatus.OK }
    } catch {
      return { status: HealthStatus.DOWN, message: 'Cannot reach Ollama server' }
    }
  }

  private parseCapabilities(info: ShowResponse, modelId: string): ModelCapabilities {
    return {
      toolCalling: info.capabilities?.includes('tools') ?? false,
      streaming: true,
      maxTokens: 2048,
      contextWindow: this.parseContextWindow(info, modelId),
    }
  }

  private parseContextWindow(info: ShowResponse, modelId: string): number {
    const fromModelInfo = this.findContextLength(info)
    if (fromModelInfo) return fromModelInfo

    const fromModelfile = this.parseNumCtxFromModelfile(info.parameters)
    if (fromModelfile) return fromModelfile

    return knownCapabilities(modelId).contextWindow
  }

  private findContextLength(info: ShowResponse): number {
    for (const [key, value] of Object.entries(info.model_info)) {
      if (typeof value === 'number' && /context_length|num_ctx/i.test(key)) {
        return value
      }
    }
    return 0
  }

  private parseNumCtxFromModelfile(parameters: string): number | undefined {
    if (!parameters) return undefined
    const match = parameters.match(/num_ctx\s+(\d+)/)
    if (match) {
      return Number(match[1])
    }
    return undefined
  }

  private toModelInfo(m: OllamaModelResponse): ModelInfo {
    return {
      modelId: m.name,
      providerId: this.providerId,
      capabilities: {
        toolCalling: false,
        streaming: true,
        maxTokens: 0,
        contextWindow: 0,
      },
      metadata: {
        size: m.size,
        modifiedAt: m.modified_at,
        details: m.details,
      },
    }
  }
}
