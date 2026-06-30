import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'
import { Context } from '@core/context/context.js'
import { SlidingWindowContextManager } from '@core/context/sliding_window_context_manager.js'
import { EventType } from '@core/events/types.js'
import { Role, type Message } from '@core/types/message_types.js'

function userMsg(content: string, tokens: number): { msg: Message; tokens: number } {
  return { msg: { role: Role.USER, content }, tokens }
}
function systemMsg(content: string, tokens: number): { msg: Message; tokens: number } {
  return { msg: { role: Role.SYSTEM, content }, tokens }
}
import type { History } from '@core/history/history_interface.js'
import { makeEventBus } from '@/tests/helpers/index.js'

function makeHistory(): History & { _messages: Message[]; _tokens: number[] } {
  const messages: Message[] = []
  const messageTokens: number[] = []
  return {
    _messages: messages,
    _tokens: messageTokens,
    messages,
    messageTokens,
    totalTokens: 0,
    length: 0,
    add: (msg: Message, tokens: number) => {
      messages.push(msg)
      messageTokens.push(tokens)
    },
    clear: () => {
      messages.length = 0
      messageTokens.length = 0
    },
  }
}

describe('Context CONTEXT_TRIM event', () => {
  let history: ReturnType<typeof makeHistory>
  let emitted: Array<{ type: string; payload: unknown }>

  function makeCapturingEventBus(): ReturnType<typeof makeEventBus> {
    return makeEventBus({
      onEmit: (type, payload) => {
        emitted.push({ type, payload })
      },
    })
  }

  beforeEach(() => {
    history = makeHistory()
    emitted = []
  })

  it('does NOT emit CONTEXT_TRIM when the context has no messages', () => {
    const bus = makeCapturingEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    context.getWindow(1000)

    assert.deepStrictEqual(emitted, [])
  })

  it('does NOT emit CONTEXT_TRIM when no trim is needed (budget is large enough)', () => {
    const bus = makeCapturingEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    history.add(userMsg('hello', 5).msg, 5)
    history.add(userMsg('world', 5).msg, 5)

    context.getWindow(1000)

    assert.deepStrictEqual(emitted, [], 'no trim should mean no event')
  })

  it('emits CONTEXT_TRIM when the trim actually reduces tokens', () => {
    const bus = makeCapturingEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    for (let i = 0; i < 20; i++) {
      history.add(userMsg(`msg-${i}`, 100).msg, 100)
    }

    context.getWindow(500)

    const trimEvent = emitted.find((e) => e.type === EventType.CONTEXT_TRIM)
    assert.ok(trimEvent, 'CONTEXT_TRIM should be emitted when tokens are reduced')
    const payload = trimEvent.payload as { beforeTokens: number; afterTokens: number }
    assert.strictEqual(payload.beforeTokens, 2000)
    assert.ok(payload.afterTokens < 2000, 'after should be less than before')
    assert.ok(payload.afterTokens <= 500, 'after should fit within budget')
  })

  it('emits CONTEXT_TRIM with correct before/after', () => {
    const bus = makeCapturingEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    for (let i = 0; i < 30; i++) {
      history.add(userMsg(`msg-${i}`, 100).msg, 100)
    }

    context.getWindow(2000)
    const trimEvent = emitted.find((e) => e.type === EventType.CONTEXT_TRIM)
    assert.ok(trimEvent)
    const payload = trimEvent.payload as { beforeTokens: number; afterTokens: number }
    assert.strictEqual(payload.beforeTokens, 3000)
    assert.ok(payload.afterTokens <= 2000, 'after should fit within budget')
    assert.ok(payload.afterTokens < payload.beforeTokens, 'after should be less than before')
  })

  it('trims correctly even when the EventBus does not capture (silent bus is fine)', () => {
    const bus = makeEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    for (let i = 0; i < 20; i++) {
      history.add(userMsg(`msg-${i}`, 100).msg, 100)
    }

    const result = context.getWindow(500)
    assert.ok(result.messages.length > 0, 'trim should still happen')
    assert.ok(result.tokens.length > 0, 'trim should still return tokens')
  })

  it('keeps the system message even when trim happens', () => {
    const bus = makeCapturingEventBus()
    const context = new Context(history, new SlidingWindowContextManager(), bus)

    history.add(systemMsg('system prompt', 50).msg, 50)
    for (let i = 0; i < 20; i++) {
      history.add(userMsg(`msg-${i}`, 100).msg, 100)
    }

    const result = context.getWindow(500)
    const systemMsgs = result.messages.filter((m) => m.role === Role.SYSTEM)
    assert.deepStrictEqual(systemMsgs.length, 1, 'system message should be preserved')
    assert.deepStrictEqual(systemMsgs[0]?.content, 'system prompt')
  })
})
