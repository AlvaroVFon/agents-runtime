import { describe, it } from 'node:test'
import assert from 'node:assert'
import { IdentityContext } from '@core/identities/identity_context.js'
import type { IdentityStackEntry } from '@core/identities/identity_types.js'

describe('IdentityContext', () => {
  const entry1: IdentityStackEntry = {
    name: 'senior-debugger',
    tagline: 'Hypothesis-driven debugging specialist.',
    description: 'Investigates non-trivial bugs.',
    roleAffinity: ['builder', 'reviewer'],
  }

  const entry2: IdentityStackEntry = {
    name: 'system-architect',
    tagline: 'Tradeoff-driven architecture decisions.',
    description: 'Designs systems under constraints.',
    roleAffinity: ['planner', 'builder'],
  }

  const entry3: IdentityStackEntry = {
    name: 'security-reviewer',
    tagline: 'Security-focused code review specialist.',
    description: 'Reviews code for vulnerabilities.',
    roleAffinity: ['reviewer'],
  }

  describe('push', () => {
    it('adds entry and current returns it', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      assert.strictEqual(ctx.current, entry1)
    })
  })

  describe('pop', () => {
    it('removes and returns top entry', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      ctx.push(entry2)
      const popped = ctx.pop()
      assert.strictEqual(popped, entry2)
      assert.strictEqual(ctx.current, entry1)
    })

    it('on empty returns undefined', () => {
      const ctx = new IdentityContext()
      const result = ctx.pop()
      assert.strictEqual(result, undefined)
    })

    it('returns entries in reverse order (LIFO)', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      ctx.push(entry2)
      ctx.push(entry3)
      assert.strictEqual(ctx.pop(), entry3)
      assert.strictEqual(ctx.pop(), entry2)
      assert.strictEqual(ctx.pop(), entry1)
      assert.strictEqual(ctx.isEmpty, true)
    })
  })

  describe('isEmpty', () => {
    it('returns true for new instance', () => {
      const ctx = new IdentityContext()
      assert.strictEqual(ctx.isEmpty, true)
    })

    it('returns false after push', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      assert.strictEqual(ctx.isEmpty, false)
    })

    it('returns true after pop of last entry', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      ctx.pop()
      assert.strictEqual(ctx.isEmpty, true)
    })
  })

  describe('buildIdentityBlock', () => {
    it('returns empty string for empty stack', () => {
      const ctx = new IdentityContext()
      assert.strictEqual(ctx.buildIdentityBlock(), '')
    })

    it('renders single entry with → prefix', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      const result = ctx.buildIdentityBlock()
      assert.ok(result.includes('→ **senior-debugger**'))
      assert.ok(result.includes('Hypothesis-driven debugging specialist.'))
    })

    it('renders multiple entries with → on top, indent on rest', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      ctx.push(entry2)
      const result = ctx.buildIdentityBlock()
      assert.ok(result.includes('→ **senior-debugger**'))
      assert.ok(result.includes('  **system-architect**'))
    })

    it('includes load_identity_section hint', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      assert.ok(ctx.buildIdentityBlock().includes('load_identity_section'))
    })

    it('has "most specific on top" in the header', () => {
      const ctx = new IdentityContext()
      ctx.push(entry1)
      assert.ok(ctx.buildIdentityBlock().includes('most specific on top'))
    })
  })
})
