import { describe, it } from 'node:test'
import assert from 'node:assert'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { FileEventStore } from '@adapters/events/event_store.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import type { Agent } from '@core/agent/agent_interface.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import type { Context } from '@core/context/context.js'
import type { History } from '@core/history/history_interface.js'
import type { Message } from '@core/types/message_types.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import type { Provider } from '@core/provider/provider_interface.js'
import { FinishReason } from '@core/model/types.js'
import { HealthStatus } from '@core/provider/types.js'
import { EventType, type Event } from '@core/events/types.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function makeModel(): Model {
  return {
    modelId: 'm',
    providerId: 'p',
    capabilities: { toolCalling: false, streaming: false, maxTokens: 1024, contextWindow: 8192 },
    tools: [],
    chat: async (): Promise<ModelResponse> => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'm',
    }),
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId: 'm',
      providerId: 'p',
      capabilities: { toolCalling: false, streaming: false, maxTokens: 1024, contextWindow: 8192 },
    }),
  }
}

function makeProvider(): Provider {
  return {
    providerId: 'p',
    getModel: async () => makeModel(),
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

function makeAgent(name: string): Agent {
  const parser = new OutputParser(new OutputStrategiesRegistry())
  return {
    name,
    system: '',
    description: '',
    tools: [],
    outputKind: OutputKind.GENERAL,
    execute: async (): Promise<ModelResponse> => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'm',
    }),
    parseOutput: (content: string) => parser.parse(content, OutputKind.GENERAL),
  }
}

function makeContext(): Context {
  const history: History = {
    messages: [],
    messageTokens: [],
    totalTokens: 0,
    length: 0,
    add: (_m: Message) => {},
    clear: () => {},
  }
  return {
    history,
    contextManager: { trim: () => ({ messages: [], tokens: [] }) },
    getWindow: () => ({ messages: [], tokens: [] }),
    addAndWindow: () => ({ messages: [], tokens: [] }),
  } as unknown as Context
}

describe('sessionId stability across Runtime.start() cycles (ADR-012)', () => {
  it('all events emitted by a Runtime share the same sessionId from ExecutionContext', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'session_id_stability_'))
    try {
      const store = new FileEventStore(join(dir, 'events.jsonl'))
      const bus = new EventBusAdapter({ logger: new ConsoleLogger('test'), eventStore: store })
      const captured: Event[] = []
      const disposable = bus.on(EventType.RUNTIME_START, (e) => {
        captured.push(e)
      })
      void disposable

      const runtime = new Runtime(
        [makeProvider()],
        [makeAgent('planner'), makeAgent('builder'), makeAgent('reviewer')],
        makeContext(),
        makeContext().history as unknown as History,
        bus,
        { defaultModelId: 'm' },
        new ExecutionContext({ defaultModelId: 'm' }, 'parent-session-123'),
      )

      runtime.start('planner', 'plan this')
      runtime.switchAgent('builder', 'build this')
      runtime.switchAgent('reviewer', 'review this')
      runtime.finish()

      assert.ok(captured.length >= 1, 'expected at least 1 event captured')
      for (const event of captured) {
        assert.strictEqual(
          event.metadata.sessionId,
          'parent-session-123',
          `event ${event.type} must carry the parent sessionId`,
        )
      }

      await store.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sessionId survives a Runtime.start() cycle (reset preserves it)', () => {
    const ctx = new ExecutionContext({ defaultModelId: 'm' }, 'parent-session-123')
    const traceBefore = ctx.traceId

    ctx.reset({ defaultModelId: 'm' })

    assert.strictEqual(ctx.sessionId, 'parent-session-123', 'sessionId must survive reset()')
    assert.notStrictEqual(ctx.traceId, traceBefore, 'traceId must rotate on reset()')
  })
})
