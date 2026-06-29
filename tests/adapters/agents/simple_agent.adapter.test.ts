import { describe, it } from 'node:test'
import assert from 'node:assert'

import type { Model } from '@/core/model/model.interface.js'
import type { ModelResponse } from '@/core/model/types.js'
import { FinishReason } from '@/core/model/types.js'
import { Role, type Message } from '@/core/types/message.types.js'
import { SimpleAgent } from '@/adapters/agents/simple_agent.adapter.js'

function createMockModel(chat: (messages: Message[]) => Promise<ModelResponse>): Model {
  return {
    modelId: 'mock',
    providerId: 'mock',
    capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 0 },
    tools: [],
    chat,
    chatStream: () => {
      throw new Error('not implemented in test mock')
    },
    countTokens: async () => 0,
    getInfo: () => ({
      modelId: 'mock',
      providerId: 'mock',
      capabilities: { toolCalling: false, streaming: false, maxTokens: 0, contextWindow: 0 },
    }),
  }
}

const stubResponse: ModelResponse = {
  content: 'mock response',
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  finishReason: FinishReason.STOP,
  modelId: 'mock',
}

describe('SimpleAgent', () => {
  it('exposes name, system, description, and tools from the constructor', () => {
    const tools: import('@/core/tool/tool.interface.js').Tool[] = []
    const agent = new SimpleAgent('test-name', 'test-system', 'test-desc', tools)

    assert.strictEqual(agent.name, 'test-name')
    assert.strictEqual(agent.system, 'test-system')
    assert.strictEqual(agent.description, 'test-desc')
    assert.strictEqual(agent.tools, tools)
  })

  it('execute calls model.chat with [system, user] messages in order', async () => {
    let captured: Message[] = []
    const model = createMockModel(async (messages) => {
      captured = [...messages]
      return stubResponse
    })

    const agent = new SimpleAgent('test', 'You are a helpful bot', '...', [])
    await agent.execute([{ role: Role.USER, content: 'hello world' }], model)

    assert.strictEqual(captured.length, 2)
    assert.deepStrictEqual(captured[0], { role: Role.SYSTEM, content: 'You are a helpful bot' })
    assert.deepStrictEqual(captured[1], { role: Role.USER, content: 'hello world' })
  })

  it('returns the ModelResponse from model.chat', async () => {
    const model = createMockModel(async () => stubResponse)
    const agent = new SimpleAgent('test', 'sys', 'desc', [])

    const result = await agent.execute([{ role: Role.USER, content: 'prompt' }], model)

    assert.strictEqual(result, stubResponse)
  })
})
