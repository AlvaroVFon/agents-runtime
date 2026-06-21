import type { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { Model } from '@/core/model/model.interface.js'
import type { ModelInfo, ModelOptions } from '@/core/model/types.js'
import type { ProviderHealth } from './types.js'

export interface Provider {
  readonly providerId: string
  readonly toolRegistry: ToolRegistry

  getModel(modelId: string, options?: ModelOptions): Promise<Model>
  listModels(): Promise<ModelInfo[]>
  health(): Promise<ProviderHealth>
}
