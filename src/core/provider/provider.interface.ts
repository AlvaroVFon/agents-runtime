import type { Tool } from '@/core/tool/tool.interface.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelInfo, ModelOptions } from '@/core/model/types.js'
import type { ProviderHealth } from './types.js'

export interface GetModelConfig {
  tools: Tool[]
  modelOptions?: ModelOptions
}

export interface Provider {
  readonly providerId: string

  getModel(modelId: string, config: GetModelConfig): Promise<Model>
  listModels(): Promise<ModelInfo[]>
  health(): Promise<ProviderHealth>
}
