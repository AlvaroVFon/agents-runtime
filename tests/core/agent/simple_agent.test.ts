import { describe, it } from 'node:test'
import assert from 'node:assert'

import { Role, type Message } from '@core/types/message_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import { SimpleAgent } from '@core/agent/simple_agent.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { IdentityContext } from '@core/identities/identity_context.js'
import { makeModel, stubResponse } from '@/tests/helpers/index.js'

describe('SimpleAgent', () => {
  it('exposes name, system, description, and tools from the constructor', () => {
    const tools: import('@core/tool/tool_interface.js').Tool[] = []
    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test-name',
      'test-system',
      'test-desc',
      tools,
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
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

    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test',
      'You are a helpful bot',
      '...',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )
    await agent.execute([{ role: Role.USER, content: 'hello world' }], model)

    assert.strictEqual(captured.length, 2)
    assert.deepStrictEqual(captured[0], { role: Role.SYSTEM, content: 'You are a helpful bot' })
    assert.deepStrictEqual(captured[1], { role: Role.USER, content: 'hello world' })
  })

  it('returns parse_error for non-JSON content', async () => {
    const model = makeModel(async () => stubResponse({ content: 'plain text response' }))
    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test',
      'sys',
      'desc',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )

    const result = await agent.execute([{ role: Role.USER, content: 'prompt' }], model)

    assert.strictEqual(result.kind, 'parse_error')
    assert.ok(result.feedback.length > 0)
    assert.ok('response' in result)
  })

  it('returns output for valid JSON content', async () => {
    const valid = JSON.stringify({ reasoning: 'ok', summary: 'done' })
    const model = makeModel(async () => stubResponse({ content: valid }))
    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test',
      'sys',
      'desc',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )

    const result = await agent.execute([{ role: Role.USER, content: 'prompt' }], model)

    assert.strictEqual(result.kind, 'output')
    assert.strictEqual(result.output.reasoning, 'ok')
    assert.deepStrictEqual(result.output, { reasoning: 'ok', summary: 'done' })
  })

  it('returns tool_calls when model responds with tool calls', async () => {
    const toolCalls = [{ id: 'tc1', name: 'bash', arguments: { cmd: 'ls' } }]
    const model = makeModel(async () => stubResponse({ toolCalls }))
    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test',
      'sys',
      'desc',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )

    const result = await agent.execute([{ role: Role.USER, content: 'prompt' }], model)

    assert.strictEqual(result.kind, 'tool_calls')
    if (result.kind === 'tool_calls') {
      assert.strictEqual(result.toolCalls.length, 1)
      assert.strictEqual(result.toolCalls[0]!.name, 'bash')
    }
  })

  it('uses base system prompt when identity stack is empty', async () => {
    let captured: Message[] = []
    const model = makeModel(async (messages) => {
      captured = [...messages]
      return stubResponse({ content: 'mock' })
    })

    const identityContext = new IdentityContext()
    const agent = new SimpleAgent(
      'test',
      'You are a helpful bot',
      '...',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )
    await agent.execute([{ role: Role.USER, content: 'hi' }], model)

    assert.strictEqual(captured[0]!.content, 'You are a helpful bot')
  })

  it('injects identity block in system prompt when stack is non-empty', async () => {
    let captured: Message[] = []
    const model = makeModel(async (messages) => {
      captured = [...messages]
      return stubResponse({ content: 'mock response' })
    })

    const identityContext = new IdentityContext()
    identityContext.push({
      name: 'senior-debugger',
      tagline: 'Expert debugger',
      description: 'Debugging expert',
      roleAffinity: ['builder'],
    })

    const agent = new SimpleAgent(
      'test',
      'You are a helpful bot',
      '...',
      [],
      OutputKind.GENERAL,
      new OutputParser(new OutputStrategiesRegistry()),
      identityContext,
    )
    await agent.execute([{ role: Role.USER, content: 'fix this bug' }], model)

    const systemContent = captured[0]!.content
    assert.ok(systemContent.includes('## Active Identities'), 'should contain identity header')
    assert.ok(systemContent.includes('senior-debugger'), 'should contain identity name')
    assert.ok(systemContent.includes('You are a helpful bot'), 'should contain base system prompt')
  })
})
