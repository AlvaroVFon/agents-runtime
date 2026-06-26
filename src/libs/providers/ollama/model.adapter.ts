import type { Ollama, Options as OllamaOptions, ChatResponse as OllamaChatResponse } from 'ollama'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolCall } from '@/core/tool/types.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import type { Model } from '@/core/model/model.interface.js'
import {
  FinishReason,
  type ModelCapabilities,
  type ModelInfo,
  type ModelOptions,
  type ModelResponse,
  type StreamChunk,
} from '@/core/model/types.js'
import type { Message } from '@/core/types/message.js'
import { mapAsyncIterable } from '@/libs/history/async_iterable.js'
import { CharDiv4TokenEstimator } from '@/libs/estimator/char_div4_token_estimator.js'
import { toolAdapter } from './tool.adapter.js'
import { messageAdapter } from './message.adapter.js'

export class OllamaModel implements Model {
  readonly providerId = 'ollama'
  readonly capabilities: ModelCapabilities
  readonly tools: Tool[]

  constructor(
    readonly modelId: string,
    private readonly client: Ollama,
    capabilities: ModelCapabilities,
    tools: Tool[],
    private readonly tokenEstimator: TokenEstimator = new CharDiv4TokenEstimator(),
  ) {
    this.capabilities = capabilities
    this.tools = tools
  }

  async chat(messages: Message[], options?: ModelOptions): Promise<ModelResponse> {
    const ollamaMessages = messageAdapter.toOllamaMany(messages)
    const req = this.createChatRequest(options)
    const response = await this.client.chat({
      model: this.modelId,
      messages: ollamaMessages,
      ...(req.tools ? { tools: req.tools } : {}),
      ...(req.options ? { options: req.options } : {}),
    })

    return this.toModelResponse(response)
  }

  chatStream(messages: Message[], options?: ModelOptions): AsyncIterable<StreamChunk> {
    const ollamaMessages = messageAdapter.toOllamaMany(messages)
    const req = this.createChatRequest(options)
    const stream = this.client.chat({
      model: this.modelId,
      messages: ollamaMessages,
      stream: true,
      ...(req.tools ? { tools: req.tools } : {}),
      ...(req.options ? { options: req.options } : {}),
    })

    return mapAsyncIterable(stream, (chunk) => this.toStreamChunk(chunk))
  }

  async countTokens(text: string): Promise<number> {
    return this.tokenEstimator.estimate(text)
  }

  getInfo(): ModelInfo {
    return {
      modelId: this.modelId,
      providerId: this.providerId,
      capabilities: this.capabilities,
    }
  }

  private toModelResponse(response: OllamaChatResponse): ModelResponse {
    return {
      ...this.toCommonFields(response),
      modelId: response.model,
    }
  }

  private toStreamChunk(chunk: OllamaChatResponse): StreamChunk {
    const toolCalls = chunk.message.tool_calls
      ? toolAdapter.toDomainMany(chunk.message.tool_calls)
      : undefined

    return {
      content: chunk.message.content,
      ...(toolCalls ? { toolCalls } : {}),
      done: chunk.done,
      ...(chunk.done ? this.toResponseTail(chunk) : {}),
    }
  }

  private toCommonFields(response: OllamaChatResponse): {
    content: string
    toolCalls?: ToolCall[]
    usage: ModelResponse['usage']
    finishReason: ModelResponse['finishReason']
  } {
    const toolCalls = response.message.tool_calls
      ? toolAdapter.toDomainMany(response.message.tool_calls)
      : undefined

    return {
      content: response.message.content,
      ...(toolCalls ? { toolCalls } : {}),
      usage: {
        promptTokens: response.prompt_eval_count,
        completionTokens: response.eval_count,
        totalTokens: response.prompt_eval_count + response.eval_count,
      },
      finishReason: this.mapFinishReason(response.done_reason, response.message.tool_calls),
    }
  }

  private toResponseTail(chunk: OllamaChatResponse): {
    finishReason: ModelResponse['finishReason']
    usage: ModelResponse['usage']
  } {
    return {
      finishReason: this.mapFinishReason(chunk.done_reason, chunk.message.tool_calls),
      usage: {
        promptTokens: chunk.prompt_eval_count,
        completionTokens: chunk.eval_count,
        totalTokens: chunk.prompt_eval_count + chunk.eval_count,
      },
    }
  }

  private buildOptions(options?: ModelOptions): Partial<OllamaOptions> | undefined {
    if (!options) return undefined
    const opts: Record<string, unknown> = {}
    if (options.temperature !== undefined) opts.temperature = options.temperature
    if (options.topP !== undefined) opts.top_p = options.topP
    if (options.maxTokens !== undefined) opts.num_predict = options.maxTokens
    if (options.stop !== undefined) opts.stop = options.stop
    if (options.seed !== undefined) opts.seed = options.seed
    if (options.frequencyPenalty !== undefined) opts.frequency_penalty = options.frequencyPenalty
    if (options.presencePenalty !== undefined) opts.presence_penalty = options.presencePenalty
    return opts as Partial<OllamaOptions>
  }

  private createChatRequest(_options?: ModelOptions) {
    return {
      tools: this.tools.length > 0 ? toolAdapter.toOllama(this.tools) : undefined,
      options: this.buildOptions(_options),
    }
  }

  private mapFinishReason(
    doneReason: string,
    toolCalls?: unknown[],
  ): FinishReason {
    if (toolCalls && toolCalls.length > 0) return FinishReason.TOOL_CALLS
    if (doneReason === FinishReason.STOP) return FinishReason.STOP
    if (doneReason === FinishReason.LENGTH) return FinishReason.LENGTH
    return FinishReason.STOP
  }
}
