import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'

import { ExampleTool } from '@/adapters/tools/<category>/example.tool.js'

describe('ExampleTool', () => {
  // shared setup (beforeEach, afterEach, const tool = new ...)

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => { /* ... */ })
  })

  describe('parse', () => {
    it('returns ok with typed args when ...', () => { /* ... */ })
    it('returns error when ...', () => { /* ... */ })
    // one it per parsing rule
  })

  describe('safe', () => {
    it('returns ok for benign input', () => { /* ... */ })
    it('rejects dangerous input', () => { /* ... */ })
  })

  describe('execute', () => {
    it('happy path', () => { /* ... */ })
    it('returns Error: ... on real failure', () => { /* ... */ })
    it('returns Error when parse fails', () => { /* ... */ })
    it('returns Error when safe fails', () => { /* ... */ })
  })

  describe('abortSignal propagation', () => {
    it('aborts long-running operation when external signal fires', () => { /* ... */ })
  })
})
