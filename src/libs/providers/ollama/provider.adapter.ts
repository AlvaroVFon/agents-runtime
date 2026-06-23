import type { Ollama, ModelResponse as OllamaModelResponse, ShowResponse } from 'ollama'
import type { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelCapabilities, ModelInfo } from '@/core/model/types.js'
import type { Provider } from '@/core/provider/provider.interface.js'
import type { ProviderHealth } from '@/core/provider/types.js'
import { CharDiv4TokenEstimator } from '@/libs/estimator/char_div4_token_estimator.js'
import { OllamaModel } from './model.adapter.js'

export class OllamaProvider implements Provider {
  readonly toolRegistry: ToolRegistry

  constructor(
    public readonly providerId: string,
    private readonly client: Ollama,
    toolRegistry: ToolRegistry,
    private readonly tokenEstimator: TokenEstimator = new CharDiv4TokenEstimator(),
  ) {
    this.toolRegistry = toolRegistry
  }

  async getModel(modelId: string): Promise<Model> {
    const info = await this.client.show({ model: modelId })
    const capabilities = this.parseCapabilities(info)
    return new OllamaModel(
      modelId,
      this.client,
      capabilities,
      this.toolRegistry.getAll(),
      this.tokenEstimator,
    )
  }

  async listModels(): Promise<ModelInfo[]> {
    const response = await this.client.list()
    return (response.models ?? []).map((m) => this.toModelInfo(m))
  }

  async health(): Promise<ProviderHealth> {
    try {
      await this.client.version()
      return { status: 'ok' }
    } catch {
      return { status: 'down', message: 'Cannot reach Ollama server' }
    }
  }

  private parseCapabilities(info: ShowResponse): ModelCapabilities {
    return {
      toolCalling: info.capabilities?.includes('tools') ?? false,
      streaming: true,
      maxTokens: this.parseNumericParam(info, 'maxTokens', 2048),
      contextWindow: this.parseContextWindow(info),
    }
  }

  private parseContextWindow(info: ShowResponse): number {
    const fromModelInfo = this.parseNumericParam(info, 'contextWindow')
    if (fromModelInfo) return fromModelInfo

    const fromModelfile = this.parseNumCtxFromModelfile(info.parameters)
    if (fromModelfile) return fromModelfile

    return 4096
  }

  private parseNumericParam(info: ShowResponse, _key: string, fallback?: number): number {
    for (const [key, value] of info.model_info) {
      if (typeof value === 'number' && /context_length|num_ctx|max_position/i.test(key)) {
        return value
      }
    }
    return fallback ?? 0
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
        toolCalling: true,
        streaming: true,
        maxTokens: 2048,
        contextWindow: 4096,
      },
      metadata: {
        size: m.size,
        modifiedAt: m.modified_at,
        details: m.details,
      },
    }
  }
}
