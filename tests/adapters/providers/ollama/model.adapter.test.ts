import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Ollama, ChatResponse } from 'ollama'
import type { Tool } from '@/core/tool/tool.interface.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'
import type { ToolParameters } from '@/core/tool/types.js'
import type { TokenEstimator } from '@/core/estimator/token_estimator.interface.js'
import { OllamaModel } from '@/adapters/providers/ollama/model.adapter.js'
import { Role } from '@/core/types/message.types.js'
import { FinishReason } from '@/core/model/types.js'

function createChatResponse(overrides?: Partial<ChatResponse>): ChatResponse {
  return {
    model: 'test-model',
    created_at: new Date(),
    message: { role: Role.ASSISTANT, content: 'Hello!' },
    done: true,
    done_reason: FinishReason.STOP,
    total_duration: 0,
    load_duration: 0,
    prompt_eval_count: 10,
    prompt_eval_duration: 0,
    eval_count: 5,
    eval_duration: 0,
    ...overrides,
  }
}

const testCapabilities = {
  toolCalling: true,
  streaming: true,
  maxTokens: 2048,
  contextWindow: 4096,
}
const testTools: Tool[] = []
const defaultEstimator: TokenEstimator = { estimate: () => 1 }

function createMockClient(overrides: Partial<Record<string, unknown>>): Ollama {
  return {
    chat: (overrides.chat as Ollama['chat']) ?? (() => Promise.reject(new Error('not mocked'))),
    show: (overrides.show as Ollama['show']) ?? (() => Promise.reject(new Error('not mocked'))),
    list: (overrides.list as Ollama['list']) ?? (() => Promise.reject(new Error('not mocked'))),
    version:
      (overrides.version as Ollama['version']) ?? (() => Promise.reject(new Error('not mocked'))),
  } as unknown as Ollama
}

describe('OllamaModel', () => {
  describe('chat()', () => {
    it('returns ModelResponse for basic chat', async () => {
      const client = createMockClient({
        chat: () => Promise.resolve(createChatResponse()),
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      const response = await model.chat([{ role: Role.USER, content: 'Hello' }])

      assert.strictEqual(response.content, 'Hello!')
      assert.strictEqual(response.finishReason, FinishReason.STOP)
      assert.strictEqual(response.modelId, 'test-model')
      assert.strictEqual(response.usage.promptTokens, 10)
      assert.strictEqual(response.usage.completionTokens, 5)
    })

    it('handles tool calls in response', async () => {
      const client = createMockClient({
        chat: () =>
          Promise.resolve(
            createChatResponse({
              message: {
                role: Role.ASSISTANT,
                content: '',
                tool_calls: [
                  {
                    function: {
                      name: 'get_weather',
                      arguments: { city: 'London' },
                    },
                  },
                ],
              },
              done_reason: FinishReason.TOOL_CALLS,
            }),
          ),
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      const response = await model.chat([{ role: Role.USER, content: 'Weather in London?' }])

      assert.strictEqual(response.content, '')
      assert.strictEqual(response.finishReason, FinishReason.TOOL_CALLS)
      assert.ok(response.toolCalls)
      assert.strictEqual(response.toolCalls.length, 1)
      assert.strictEqual(response.toolCalls[0]!.name, 'get_weather')
    })

    it('passes options to Ollama', async () => {
      let capturedOptions: unknown
      const client = createMockClient({
        chat: (request: unknown) => {
          capturedOptions = request
          return Promise.resolve(createChatResponse())
        },
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      await model.chat([{ role: Role.USER, content: 'Hi' }], {
        temperature: 0.5,
        maxTokens: 100,
      })

      const req = capturedOptions as Record<string, unknown>
      const opts = req.options as Record<string, unknown>
      assert.strictEqual(opts.temperature, 0.5)
      assert.strictEqual(opts.num_predict, 100)
    })

    it('maps done_reason length to finishReason length', async () => {
      const client = createMockClient({
        chat: () => Promise.resolve(createChatResponse({ done_reason: FinishReason.LENGTH })),
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      const response = await model.chat([{ role: Role.USER, content: 'Hi' }])

      assert.strictEqual(response.finishReason, FinishReason.LENGTH)
    })

    it('passes only topP option', async () => {
      let capturedOptions: unknown
      const client = createMockClient({
        chat: (request: unknown) => {
          capturedOptions = request
          return Promise.resolve(createChatResponse())
        },
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      await model.chat([{ role: Role.USER, content: 'Hi' }], { topP: 0.9 })

      const opts = (capturedOptions as Record<string, unknown>).options as Record<string, unknown>
      assert.strictEqual(opts.top_p, 0.9)
      assert.strictEqual(opts.temperature, undefined)
    })

    it('passes only stop option', async () => {
      let capturedOptions: unknown
      const client = createMockClient({
        chat: (request: unknown) => {
          capturedOptions = request
          return Promise.resolve(createChatResponse())
        },
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      await model.chat([{ role: Role.USER, content: 'Hi' }], { stop: ['\n', '###'] })

      const opts = (capturedOptions as Record<string, unknown>).options as Record<string, unknown>
      assert.deepStrictEqual(opts.stop, ['\n', '###'])
    })

    it('calls chat with no options when none provided', async () => {
      let capturedOptions: unknown
      const client = createMockClient({
        chat: (request: unknown) => {
          capturedOptions = request
          return Promise.resolve(createChatResponse())
        },
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      await model.chat([{ role: Role.USER, content: 'Hi' }])

      const req = capturedOptions as Record<string, unknown>
      assert.strictEqual(req.options, undefined)
    })
  })

  describe('chatStream()', () => {
    it('yields chunks from stream', async () => {
      const client = createMockClient({
        chat: (request: unknown) => {
          const req = request as { stream?: boolean }
          if (req.stream) {
            return Promise.resolve(
              (async function* () {
                yield createChatResponse({
                  message: { role: Role.ASSISTANT, content: 'Hel' },
                  done: false,
                })
                yield createChatResponse({
                  message: { role: Role.ASSISTANT, content: 'lo!' },
                  done: true,
                  done_reason: FinishReason.STOP,
                })
              })(),
            )
          }
          return Promise.resolve(createChatResponse())
        },
      })
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      const chunks: string[] = []
      for await (const chunk of model.chatStream([{ role: Role.USER, content: 'Hi' }])) {
        chunks.push(chunk.content)
        if (chunk.done) {
          assert.strictEqual(chunk.finishReason, FinishReason.STOP)
          assert.ok(chunk.usage)
        }
      }

      assert.deepStrictEqual(chunks, ['Hel', 'lo!'])
    })
  })

  describe('getInfo()', () => {
    it('returns model info', () => {
      const client = createMockClient({})
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        defaultEstimator,
      )

      const info = model.getInfo()

      assert.strictEqual(info.modelId, 'test-model')
      assert.strictEqual(info.providerId, 'ollama')
      assert.ok(info.capabilities.toolCalling)
      assert.ok(info.capabilities.streaming)
    })
  })

  describe('tools', () => {
    it('returns empty array when no tools registered', () => {
      const client = createMockClient({})
      const model = new OllamaModel('test-model', client, testCapabilities, [], defaultEstimator)

      assert.deepStrictEqual(model.tools, [])
    })

    it('reflects the tools passed from registry', () => {
      const client = createMockClient({})
      const registry = new ToolRegistry()
      const stub = new (class implements Tool {
        readonly name = 'ping'
        readonly description = 'A ping tool'
        readonly parameters: ToolParameters = { properties: {} }
        validate = (): { ok: true; args: Record<string, unknown> } => ({ ok: true, args: {} })
        safe = (args: unknown) => ({ ok: true, args }) as const
        execute = async (args: Record<string, unknown>, toolCallId: string) => ({
          toolCallId,
          output: 'pong',
        })
      })()
      registry.register(stub)
      const model = new OllamaModel(
        'test-model',
        client,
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
      const client = createMockClient({})
      const fakeEstimator: TokenEstimator = { estimate: (text: string) => text.length * 2 }
      const model = new OllamaModel(
        'test-model',
        client,
        testCapabilities,
        testTools,
        fakeEstimator,
      )

      assert.strictEqual(await model.countTokens('hi'), 4)
    })
  })
})
