import { describe, it, mock } from 'node:test'
import assert from 'node:assert'

import type { Tool } from '@/core/tool/tool.interface.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { ToolParameters } from '@/core/tool/types.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import { OpenAIModel } from '@/adapters/providers/openai/model.adapter.js'
import { Role } from '@/core/types/message.types.js'
import { FinishReason } from '@/core/model/types.js'

const testCapabilities = {
  toolCalling: true,
  streaming: true,
  maxTokens: 4096,
  contextWindow: 8192,
}

const testTools: Tool[] = []
const defaultEstimator: TokenEstimator = { estimate: () => 1 }

function createCompletionResponse(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'chatcmpl-123',
    object: 'chat.completion',
    created: 1677652288,
    model: 'gpt-4',
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: 'Hello!', refusal: null },
        finish_reason: 'stop',
        logprobs: null,
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    ...overrides,
  }
}

function createMockClient(overrides?: {
  create?: ReturnType<typeof mock.fn>
}): Record<string, unknown> {
  return {
    chat: {
      completions: {
        create: overrides?.create ?? mock.fn(() => Promise.resolve(createCompletionResponse())),
      },
    },
    models: {
      list: mock.fn(() => Promise.resolve({ data: [] })),
      retrieve: mock.fn(() =>
        Promise.resolve({ id: 'gpt-4', created: 1, owned_by: 'openai', object: 'model' }),
      ),
    },
  }
}

function createModel(client: Record<string, unknown>): OpenAIModel {
  return new OpenAIModel('gpt-4', client as never, testCapabilities, testTools, defaultEstimator)
}

describe('OpenAIModel', () => {
  describe('chat()', () => {
    it('returns ModelResponse for basic chat', async () => {
      let capturedParams: unknown
      const client = createMockClient({
        create: mock.fn((params: unknown) => {
          capturedParams = params
          return Promise.resolve(createCompletionResponse())
        }),
      })

      const model = createModel(client)
      const response = await model.chat([{ role: Role.USER, content: 'Hello' }])

      const captured = capturedParams as Record<string, unknown>
      assert.strictEqual(captured.model, 'gpt-4')
      assert.strictEqual(response.content, 'Hello!')
      assert.strictEqual(response.finishReason, FinishReason.STOP)
      assert.strictEqual(response.modelId, 'gpt-4')
      assert.strictEqual(response.usage.promptTokens, 10)
      assert.strictEqual(response.usage.completionTokens, 5)
    })

    it('handles tool calls in response', async () => {
      const client = createMockClient({
        create: mock.fn(() =>
          Promise.resolve(
            createCompletionResponse({
              choices: [
                {
                  index: 0,
                  message: {
                    role: 'assistant',
                    content: null,
                    refusal: null,
                    tool_calls: [
                      {
                        id: 'call_abc',
                        type: 'function',
                        function: { name: 'get_weather', arguments: '{"city":"London"}' },
                      },
                    ],
                  },
                  finish_reason: 'tool_calls',
                  logprobs: null,
                },
              ],
            }),
          ),
        ),
      })

      const model = createModel(client)
      const response = await model.chat([{ role: Role.USER, content: 'Weather?' }])

      assert.strictEqual(response.content, '')
      assert.strictEqual(response.finishReason, FinishReason.TOOL_CALLS)
      assert.ok(response.toolCalls)
      assert.strictEqual(response.toolCalls!.length, 1)
      assert.strictEqual(response.toolCalls![0]!.name, 'get_weather')
    })

    it('passes options to SDK params', async () => {
      let capturedParams: unknown
      const client = createMockClient({
        create: mock.fn((params: unknown) => {
          capturedParams = params
          return Promise.resolve(createCompletionResponse())
        }),
      })

      const model = createModel(client)
      await model.chat([{ role: Role.USER, content: 'Hi' }], {
        temperature: 0.5,
        maxTokens: 100,
      })

      const params = capturedParams as Record<string, unknown>
      assert.strictEqual(params.temperature, 0.5)
      assert.strictEqual(params.max_tokens, 100)
    })

    it('maps length finish reason', async () => {
      const client = createMockClient({
        create: mock.fn(() =>
          Promise.resolve(
            createCompletionResponse({
              choices: [
                {
                  index: 0,
                  message: { role: 'assistant', content: '...', refusal: null },
                  finish_reason: 'length',
                  logprobs: null,
                },
              ],
            }),
          ),
        ),
      })

      const model = createModel(client)
      const response = await model.chat([{ role: Role.USER, content: 'Hi' }])
      assert.strictEqual(response.finishReason, FinishReason.LENGTH)
    })
  })

  describe('chatStream()', () => {
    it('yields chunks from SDK stream', async () => {
      async function* stream(): AsyncIterable<Record<string, unknown>> {
        yield {
          id: '1',
          object: 'chat.completion.chunk',
          created: 1,
          model: 'gpt-4',
          choices: [
            {
              index: 0,
              delta: { content: 'Hel' },
              finish_reason: null,
              logprobs: null,
            },
          ],
        }
        yield {
          id: '1',
          object: 'chat.completion.chunk',
          created: 1,
          model: 'gpt-4',
          choices: [
            {
              index: 0,
              delta: { content: 'lo!' },
              finish_reason: null,
              logprobs: null,
            },
          ],
        }
        yield {
          id: '1',
          object: 'chat.completion.chunk',
          created: 1,
          model: 'gpt-4',
          choices: [
            {
              index: 0,
              delta: {},
              finish_reason: 'stop',
              logprobs: null,
            },
          ],
        }
      }

      const client = createMockClient({
        create: mock.fn(() => stream()),
      })

      const model = createModel(client)
      const chunks: string[] = []
      for await (const chunk of model.chatStream([{ role: Role.USER, content: 'Hi' }])) {
        chunks.push(chunk.content)
        if (chunk.done) {
          assert.strictEqual(chunk.finishReason, FinishReason.STOP)
        }
      }

      assert.deepStrictEqual(chunks, ['Hel', 'lo!', ''])
    })
  })

  describe('getInfo()', () => {
    it('returns model info', () => {
      const client = createMockClient()
      const model = createModel(client)
      const info = model.getInfo()
      assert.strictEqual(info.modelId, 'gpt-4')
      assert.strictEqual(info.providerId, 'openai')
      assert.ok(info.capabilities.toolCalling)
      assert.ok(info.capabilities.streaming)
    })
  })

  describe('tools', () => {
    it('returns empty array when no tools registered', () => {
      const client = createMockClient()
      const model = createModel(client)
      assert.deepStrictEqual(model.tools, [])
    })

    it('reflects tools from registry', () => {
      const registry = new ToolRegistry()
      const stub = new (class implements Tool {
        readonly name = 'ping'
        readonly description = 'A ping tool'
        readonly parameters: ToolParameters = { properties: {} }
        validate = () => ({ ok: true, args: {} }) as const
        execute = async () => ({ toolCallId: '', output: 'pong' })
        safe = (args: unknown) => ({ ok: true, args }) as const
      })()
      registry.register(stub)

      const client = createMockClient()
      const model = new OpenAIModel(
        'gpt-4',
        client as never,
        testCapabilities,
        registry.getAll(),
        defaultEstimator,
      )
      assert.strictEqual(model.tools.length, 1)
      assert.strictEqual(model.tools[0]!.name, 'ping')
    })
  })

  describe('countTokens()', () => {
    it('delegates to injected TokenEstimator', async () => {
      const fakeEstimator: TokenEstimator = { estimate: (text: string) => text.length * 2 }
      const client = createMockClient()
      const model = new OpenAIModel(
        'gpt-4',
        client as never,
        testCapabilities,
        testTools,
        fakeEstimator,
      )
      assert.strictEqual(await model.countTokens('hi'), 4)
    })
  })
})
