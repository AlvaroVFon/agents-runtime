import { describe, it } from 'node:test'
import assert from 'node:assert'

import { Role, type Message } from '@/core/types/message.types.js'
import { OutputParser } from '@/core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@/core/agent/output_strategies.registry.js'
import { SimpleAgent } from '@/adapters/agents/simple_agent.adapter.js'
import { OutputKind } from '@/core/agent/agent.types.js'
import { makeModel, stubResponse } from '@/tests/helpers/index.js'

describe('SimpleAgent', () => {
  it('exposes name, system, description, and tools from the constructor', () => {
    const tools: import('@/core/tool/tool.interface.js').Tool[] = []
    const agent = new SimpleAgent(
      'test-name',
      'test-system',
      'test-desc',
      tools,
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
    )

    assert.strictEqual(agent.name, 'test-name')
    assert.strictEqual(agent.system, 'test-system')
    assert.strictEqual(agent.description, 'test-desc')
    assert.strictEqual(agent.tools, tools)
  })

  it('execute calls model.chat with [system, user] messages in order', async () => {
    let captured: Message[] = []
    const model = makeModel(async (messages) => {
      captured = [...messages]
      return stubResponse({ content: 'mock response' })
    })

    const agent = new SimpleAgent(
      'test',
      'You are a helpful bot',
      '...',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
    )
    await agent.execute([{ role: Role.USER, content: 'hello world' }], model)

    assert.strictEqual(captured.length, 2)
    assert.deepStrictEqual(captured[0], { role: Role.SYSTEM, content: 'You are a helpful bot' })
    assert.deepStrictEqual(captured[1], { role: Role.USER, content: 'hello world' })
  })

  it('returns the ModelResponse from model.chat', async () => {
    const expected = stubResponse({ content: 'mock response' })
    const model = makeModel(async () => expected)
    const agent = new SimpleAgent(
      'test',
      'sys',
      'desc',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
    )

    const result = await agent.execute([{ role: Role.USER, content: 'prompt' }], model)

    assert.strictEqual(result, expected)
  })
})
