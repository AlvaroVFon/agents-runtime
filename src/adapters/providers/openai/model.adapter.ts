import OpenAI from 'openai'
import type { Tool } from '@/core/tool/tool.interface.js'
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
import type { Message } from '@/core/types/message.types.js'
import { ProviderId } from '@/core/provider/provider_id.js'
import { mapAsyncIterable } from '@/adapters/history/async_iterable.js'
import { toolAdapter } from './tool.adapter.js'
import { messageAdapter } from './message.adapter.js'

export class OpenAIModel implements Model {
  readonly providerId = ProviderId.OpenAI
  readonly capabilities: ModelCapabilities
  readonly tools: Tool[]

  constructor(
    readonly modelId: string,
    private readonly client: OpenAI,
    capabilities: ModelCapabilities,
    tools: Tool[],
    private readonly tokenEstimator: TokenEstimator,
  ) {
    this.capabilities = capabilities
    this.tools = tools
  }

  async chat(messages: Message[], options?: ModelOptions): Promise<ModelResponse> {
    const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
      model: this.modelId,
      messages: messageAdapter.toOpenAIMany(messages),
      ...(this.toSDKOptions(options) as Record<string, unknown>),
    }

    const response = await this.client.chat.completions.create(params)

    return this.toModelResponse(response)
  }

  chatStream(messages: Message[], options?: ModelOptions): AsyncIterable<StreamChunk> {
    const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming = {
      model: this.modelId,
      messages: messageAdapter.toOpenAIMany(messages),
      stream: true,
      ...(this.toSDKOptions(options) as Record<string, unknown>),
    }

    const streamPromise = this.client.chat.completions.create(params)

    return mapAsyncIterable(streamPromise, (chunk) => this.toStreamChunk(chunk))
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

  private toSDKOptions(options?: ModelOptions): Record<string, unknown> {
    if (!options) return {}
    const opts: Record<string, unknown> = {}
    if (options.temperature !== undefined) opts.temperature = options.temperature
    if (options.topP !== undefined) opts.top_p = options.topP
    if (options.maxTokens !== undefined) opts.max_tokens = options.maxTokens
    if (options.stop !== undefined) opts.stop = options.stop
    if (options.seed !== undefined) opts.seed = options.seed
    if (options.frequencyPenalty !== undefined) opts.frequency_penalty = options.frequencyPenalty
    if (options.presencePenalty !== undefined) opts.presence_penalty = options.presencePenalty
    if (options.signal !== undefined) opts.signal = options.signal
    if (this.tools.length > 0) {
      opts.tools = toolAdapter.toSDK(this.tools)
    }
    return opts
  }

  private toModelResponse(response: OpenAI.Chat.Completions.ChatCompletion): ModelResponse {
    const choice = response.choices[0]!
    const toolCalls = choice.message.tool_calls
      ? toolAdapter.toDomainMany(choice.message.tool_calls)
      : undefined

    return {
      content: choice.message.content ?? '',
      ...(toolCalls ? { toolCalls } : {}),
      usage: {
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        totalTokens: response.usage?.total_tokens ?? 0,
      },
      finishReason: this.mapFinishReason(choice.finish_reason, toolCalls),
      modelId: response.model,
    }
  }

  private toStreamChunk(chunk: OpenAI.Chat.Completions.ChatCompletionChunk): StreamChunk {
    const choice = chunk.choices[0]
    const toolCalls = choice?.delta?.tool_calls
      ? toolAdapter.toDomainFromDelta(choice.delta.tool_calls)
      : undefined

    return {
      content: choice?.delta?.content ?? '',
      ...(toolCalls ? { toolCalls } : {}),
      done: choice?.finish_reason !== null && choice?.finish_reason !== undefined,
      ...(choice?.finish_reason
        ? { finishReason: this.mapFinishReason(choice.finish_reason) }
        : {}),
    }
  }

  private mapFinishReason(reason: string | null, toolCalls?: unknown[]): FinishReason {
    if (toolCalls && toolCalls.length > 0) return FinishReason.TOOL_CALLS
    if (reason === FinishReason.TOOL_CALLS) return FinishReason.TOOL_CALLS
    if (reason === FinishReason.STOP) return FinishReason.STOP
    if (reason === FinishReason.LENGTH) return FinishReason.LENGTH
    return FinishReason.STOP
  }
}
