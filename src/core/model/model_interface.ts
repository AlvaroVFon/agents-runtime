import type { ModelCapabilities, ModelOptions, ModelResponse } from '@core/model/types.js'
import type { Message } from '@core/types/message_types.js'

export interface Model {
  readonly modelId: string
  readonly capabilities: ModelCapabilities

  chat(messages: Message[], options?: ModelOptions): Promise<ModelResponse>
}
