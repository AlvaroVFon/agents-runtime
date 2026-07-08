import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

import { PopIdentityTool } from '@core/tool/pop_identity_tool.js'
import { IdentityContext } from '@core/identities/identity_context.js'
import type { IdentityStackEntry } from '@core/identities/identity_types.js'

describe('PopIdentityTool', () => {
  let context: IdentityContext
  let tool: PopIdentityTool

  const entry1: IdentityStackEntry = {
    name: 'senior-debugger',
    tagline: 'Hypothesis-driven debugging specialist.',
    description: 'Finds bugs.',
    roleAffinity: ['builder'],
  }

  const entry2: IdentityStackEntry = {
    name: 'system-architect',
    tagline: 'Tradeoff-driven architecture decisions.',
    description: 'Designs systems.',
    roleAffinity: ['planner'],
  }

  beforeEach(() => {
    context = new IdentityContext()
    tool = new PopIdentityTool(context)
  })

  describe('metadata', () => {
    it('exposes name and description', () => {
      assert.strictEqual(tool.name, 'pop_identity')
      assert.ok(tool.description.length > 0)
    })

    it('has no parameters', () => {
      assert.deepStrictEqual(tool.parameters.properties, {})
    })
  })

  describe('execute', () => {
    it('pop returns confirmation with previous identity name', async () => {
      context.push(entry1)
      context.push(entry2)

      const result = await tool.execute({}, 'call_1')

      assert.strictEqual(result.toolCallId, 'call_1')
      assert.ok(result.output.includes('← Popped **system-architect**'))
      assert.ok(result.output.includes('Returned to **senior-debugger**'))
      assert.strictEqual(context.current?.name, 'senior-debugger')
    })

    it('pop on single-entry stack returns "No identities remain active"', async () => {
      context.push(entry1)

      const result = await tool.execute({}, 'call_2')

      assert.ok(result.output.includes('← Popped **senior-debugger**'))
      assert.ok(result.output.includes('No identities remain active'))
      assert.strictEqual(context.isEmpty, true)
    })

    it('pop on empty stack returns "No identities to pop"', async () => {
      const result = await tool.execute({}, 'call_3')

      assert.strictEqual(result.output, '← No identities to pop.')
      assert.strictEqual(context.isEmpty, true)
    })

    it('pop removes the entry from IdentityContext', async () => {
      context.push(entry1)
      context.push(entry2)

      await tool.execute({}, 'call_4')

      assert.strictEqual(context.current, entry1)
      assert.strictEqual(context.isEmpty, false)

      await tool.execute({}, 'call_5')

      assert.strictEqual(context.isEmpty, true)
    })
  })
})
