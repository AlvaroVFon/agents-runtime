import type { Tool } from '@core/tool/tool_interface.js'
import type {
  ModelCapabilities,
  ModelInfo,
  ModelOptions,
  ModelResponse,
  StreamChunk,
} from '@core/model/types.js'
import type { Message } from '@core/types/message_types.js'

export interface Model {
  readonly modelId: string
  readonly providerId: string
  readonly capabilities: ModelCapabilities
  readonly tools: Tool[]

  chat(messages: Message[], options?: ModelOptions): Promise<ModelResponse>
  chatStream(messages: Message[], options?: ModelOptions): AsyncIterable<StreamChunk>
  countTokens(text: string): Promise<number>
  getInfo(): ModelInfo
}
