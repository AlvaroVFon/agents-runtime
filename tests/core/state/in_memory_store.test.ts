import { describe, it } from 'node:test'
import assert from 'node:assert'
import { InMemoryStateStore } from '@/adapters/state/in_memory_store.js'

describe('InMemoryStateStore', () => {
  it('starts empty', () => {
    const store = new InMemoryStateStore()
    assert.strictEqual(store.size, 0)
    assert.strictEqual(store.keys().length, 0)
  })

  it('stores and retrieves values', () => {
    const store = new InMemoryStateStore()
    store.set('key1', 'value1')
    store.set('key2', 42)
    assert.strictEqual(store.get('key1'), 'value1')
    assert.strictEqual(store.get('key2'), 42)
  })

  it('returns undefined for missing keys', () => {
    const store = new InMemoryStateStore()
    assert.strictEqual(store.get('nonexistent'), undefined)
  })

  it('has returns correct boolean', () => {
    const store = new InMemoryStateStore()
    store.set('a', 1)
    assert.strictEqual(store.has('a'), true)
    assert.strictEqual(store.has('b'), false)
  })

  it('deletes values', () => {
    const store = new InMemoryStateStore()
    store.set('x', 10)
    store.delete('x')
    assert.strictEqual(store.has('x'), false)
    assert.strictEqual(store.size, 0)
  })

  it('clear removes all values', () => {
    const store = new InMemoryStateStore()
    store.set('a', 1)
    store.set('b', 2)
    store.clear()
    assert.strictEqual(store.size, 0)
    assert.strictEqual(store.keys().length, 0)
  })

  it('snapshot returns all entries as plain object', () => {
    const store = new InMemoryStateStore()
    store.set('name', 'test')
    store.set('count', 3)
    const snap = store.snapshot()
    assert.deepStrictEqual(snap, { name: 'test', count: 3 })
  })

  it('restore replaces all entries', () => {
    const store = new InMemoryStateStore()
    store.set('old', 'data')
    store.restore({ a: 1, b: 2 })
    assert.strictEqual(store.size, 2)
    assert.strictEqual(store.get('a'), 1)
    assert.strictEqual(store.has('old'), false)
  })

  it('keys returns all stored keys', () => {
    const store = new InMemoryStateStore()
    store.set('a', 1)
    store.set('b', 2)
    assert.deepStrictEqual(store.keys().sort(), ['a', 'b'])
  })

  it('size reflects number of stored entries', () => {
    const store = new InMemoryStateStore()
    assert.strictEqual(store.size, 0)
    store.set('a', 1)
    assert.strictEqual(store.size, 1)
    store.set('b', 2)
    assert.strictEqual(store.size, 2)
    store.delete('a')
    assert.strictEqual(store.size, 1)
  })
})
