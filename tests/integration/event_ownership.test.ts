import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ExecutionContext } from '@core/runtime/execution_context.js'
import { Runtime } from '@core/runtime/runtime.js'
import { PlanBuildReviewLoop } from '@core/loop/plan_build_review_loop.js'
import { EventBusAdapter } from '@adapters/events/event_bus.js'
import { FileEventStore } from '@adapters/events/event_store.js'
import { ConsoleLogger } from '@adapters/logger/adapters/console_logger.js'
import { AgentName } from '@core/agent/agent_types.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import type { Context } from '@core/context/context.js'
import { FinishReason } from '@core/model/types.js'
import type { Agent } from '@core/agent/agent_interface.js'
import type { Event, EventPayloads } from '@core/events/types.js'
import { EventType } from '@core/events/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { History } from '@core/history/history_interface.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import type { Provider } from '@core/provider/provider_interface.js'
import type { Tool } from '@core/tool/tool_interface.js'
import { HealthStatus } from '@core/provider/types.js'
import type { Message } from '@core/types/message_types.js'

type Captured = { type: EventType; metadata: { sessionId?: string; traceId: string } }

const RUNTIME_OWNED_PREFIXES = [
  'agent:',
  'runtime:',
  'model:',
  'tool:',
  'state:',
  'context:',
] as const
const LOOP_OWNED_PREFIXES = ['workflow:'] as const

function ownerOf(type: string): 'runtime' | 'loop' | 'unknown' {
  if ((RUNTIME_OWNED_PREFIXES as readonly string[]).some((p) => type.startsWith(p)))
    return 'runtime'
  if ((LOOP_OWNED_PREFIXES as readonly string[]).some((p) => type.startsWith(p))) return 'loop'
  return 'unknown'
}

function planJson(steps: number): string {
  return JSON.stringify({
    reasoning: 'ok',
    objective: 'do',
    steps: Array.from({ length: steps }, (_, i) => ({
      id: `s${i + 1}`,
      description: `step ${i + 1}`,
      agent: 'builder',
      expectedOutcome: 'done',
      complexity: 'low',
    })),
  })
}

function reviewJson(approved: boolean, feedback = ''): string {
  return JSON.stringify({ reasoning: 'ok', approved, feedback, issues: [] })
}

function buildJson(text: string): string {
  return JSON.stringify({ reasoning: 'ok', summary: text, keyFindings: [] })
}

function makeStubModel(responses: ModelResponse[]): Model {
  let i = 0
  return {
    modelId: 'stub',
    providerId: 'stub',
    capabilities: { toolCalling: false, streaming: false, maxTokens: 1024, contextWindow: 8192 },
    tools: [],
    chat: async () => {
      const r = responses[i] ?? responses[responses.length - 1]
      if (!r) {
        return {
          content: '',
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          finishReason: FinishReason.STOP,
          modelId: 'stub',
        }
      }
      i++
      return r
    },
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId: 'stub',
      providerId: 'stub',
      capabilities: { toolCalling: false, streaming: false, maxTokens: 1024, contextWindow: 8192 },
    }),
  }
}

function makeProvider(model: Model): Provider {
  return {
    providerId: 'stub',
    getModel: async () => model,
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

function makeAgent(name: string, outputKind: OutputKind): Agent {
  const parser = new OutputParser(new OutputStrategiesRegistry())
  return {
    name,
    system: '',
    description: '',
    tools: [] as Tool[],
    outputKind,
    execute: async (): Promise<ModelResponse> => ({
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'stub',
    }),
    parseOutput: (content: string) => parser.parse(content, outputKind),
  }
}

function makeHistory(): History {
  const messages: Message[] = []
  return {
    messages,
    messageTokens: [],
    totalTokens: 0,
    length: 0,
    add: (msg: Message) => {
      messages.push(msg)
    },
    clear: () => {
      messages.length = 0
    },
  }
}

function makeContext(history: History, eventBus: EventBus): Context {
  return {
    history,
    contextManager: {
      trim: () => ({ messages: [...history.messages], tokens: [] }),
    },
    getWindow: () => ({ messages: [...history.messages], tokens: [] }),
    addAndWindow: (msg: Message) => {
      history.add(msg)
      return { messages: [...history.messages], tokens: [] }
    },
    eventBus,
  } as unknown as Context
}

describe('event ownership matrix (ADR-010)', () => {
  let rootDir: string
  let bus: EventBusAdapter
  let store: FileEventStore
  let captured: Captured[]
  let disposables: { [Symbol.dispose]: () => void }[]

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `event_ownership_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    store = new FileEventStore(join(rootDir, 'events.jsonl'))
    bus = new EventBusAdapter({ logger: new ConsoleLogger('eventbus'), eventStore: store })
    captured = []
    disposables = []
    for (const t of Object.values(EventType)) {
      disposables.push(
        bus.on(t, (e: Event) => {
          captured.push({
            type: e.type,
            metadata: {
              traceId: e.metadata.traceId,
              ...(e.metadata.sessionId ? { sessionId: e.metadata.sessionId } : {}),
            },
          })
        }),
      )
    }
  })

  afterEach(async () => {
    disposables.forEach((d) => d[Symbol.dispose]())
    await store.close()
    await rm(rootDir, { recursive: true, force: true })
  })

  it('PlanBuildReviewLoop interleaves WORKFLOW_* with RUNTIME_/AGENT_* in the documented order', async () => {
    const stubModel = makeStubModel([
      {
        content: planJson(2),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: buildJson('done'),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: reviewJson(true),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
    ])
    const history = makeHistory()
    const runtime = new Runtime(
      [makeProvider(stubModel)],
      [
        makeAgent(AgentName.PLANNER, OutputKind.PLAN),
        makeAgent(AgentName.BUILDER, OutputKind.GENERAL),
        makeAgent(AgentName.REVIEWER, OutputKind.REVIEW),
      ],
      makeContext(history, bus),
      history,
      bus,
      { defaultModelId: 'stub' },
      new ExecutionContext({ defaultModelId: 'stub' }),
    )
    const loop = new PlanBuildReviewLoop(runtime, 3, bus)

    await loop.execute(AgentName.PLANNER, 'noop task', 'stub')

    const sequence = captured.map((e) => e.type)
    assert.ok(sequence.length > 0, 'No events captured')

    const offenders = sequence.filter((t) => ownerOf(t) === 'unknown')
    assert.deepStrictEqual(offenders, [], `Unowned event types: ${offenders.join(', ')}`)

    const firstWorkflow = sequence.findIndex((t) => t.startsWith('workflow:'))
    const firstRuntime = sequence.findIndex((t) => t.startsWith('runtime:'))
    assert.ok(firstWorkflow >= 0, 'No WORKFLOW_* event in sequence')
    assert.ok(firstRuntime >= 0, 'No RUNTIME_* event in sequence')
    assert.ok(firstWorkflow < firstRuntime, 'WORKFLOW_START must come before RUNTIME_START')

    const firstAgentStart = sequence.findIndex((t) => t === EventType.AGENT_START)
    assert.ok(
      firstAgentStart > firstRuntime,
      'AGENT_START must come after RUNTIME_START (Runtime emits them in that order)',
    )

    const workflowComplete = sequence.lastIndexOf(EventType.WORKFLOW_COMPLETE)
    const runtimeStop = sequence.lastIndexOf(EventType.RUNTIME_STOP)
    assert.ok(
      workflowComplete < runtimeStop,
      'WORKFLOW_COMPLETE must come before RUNTIME_STOP (loop announces first per ADR-010)',
    )

    const storeFromBus = bus.getStore()
    assert.ok(storeFromBus, 'EventStore should be present')
    const allFromStore = storeFromBus.getAll()
    assert.strictEqual(
      allFromStore.length,
      captured.length,
      'EventStore must have recorded every emitted event (no in-memory vs disk drift)',
    )
  })

  it('loop only emits WORKFLOW_* — never RUNTIME_/AGENT_/MODEL_/TOOL_*', async () => {
    const stubModel = makeStubModel([
      {
        content: planJson(2),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: buildJson('done'),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: reviewJson(true),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
    ])
    const history = makeHistory()
    const runtime = new Runtime(
      [makeProvider(stubModel)],
      [
        makeAgent(AgentName.PLANNER, OutputKind.PLAN),
        makeAgent(AgentName.BUILDER, OutputKind.GENERAL),
        makeAgent(AgentName.REVIEWER, OutputKind.REVIEW),
      ],
      makeContext(history, bus),
      history,
      bus,
      { defaultModelId: 'stub' },
      new ExecutionContext({ defaultModelId: 'stub' }),
    )

    const originalEmit = bus.emit.bind(bus)
    const nonLoopEmissions: string[] = []
    const seen: string[] = []
    bus.emit = ((type: EventType, payload?: EventPayloads[EventType]) => {
      const stack = new Error().stack ?? ''
      const fromLoop = stack.includes('plan_build_review_loop')
      seen.push(type)
      if (!fromLoop) nonLoopEmissions.push(type)
      return originalEmit(type, payload)
    }) as typeof bus.emit

    const loop = new PlanBuildReviewLoop(runtime, 3, bus)
    try {
      await loop.execute(AgentName.PLANNER, 'task', 'stub')
    } finally {
      bus.emit = originalEmit as typeof bus.emit
    }

    assert.ok(seen.length > 0, 'No events observed')
    assert.deepStrictEqual(
      nonLoopEmissions,
      [],
      `Loop must not emit non-WORKFLOW_* events. Offenders: ${nonLoopEmissions.join(', ')}`,
    )
  })

  it('Runtime only emits non-WORKFLOW_* — never WORKFLOW_*', async () => {
    const stubModel = makeStubModel([
      {
        content: planJson(2),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: buildJson('done'),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
      {
        content: reviewJson(true),
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        finishReason: FinishReason.STOP,
        modelId: 'stub',
      },
    ])
    const history = makeHistory()
    const runtime = new Runtime(
      [makeProvider(stubModel)],
      [
        makeAgent(AgentName.PLANNER, OutputKind.PLAN),
        makeAgent(AgentName.BUILDER, OutputKind.GENERAL),
        makeAgent(AgentName.REVIEWER, OutputKind.REVIEW),
      ],
      makeContext(history, bus),
      history,
      bus,
      { defaultModelId: 'stub' },
      new ExecutionContext({ defaultModelId: 'stub' }),
    )
    const loop = new PlanBuildReviewLoop(runtime, 3, bus)

    const originalEmit = bus.emit.bind(bus)
    const workflowEmitted: string[] = []
    bus.emit = ((type: EventType, payload?: EventPayloads[EventType]) => {
      const stack = new Error().stack ?? ''
      const fromRuntime = stack.includes('runtime.ts') || stack.includes('execution_context')
      if (type.startsWith('workflow:') && fromRuntime) workflowEmitted.push(type)
      return originalEmit(type, payload)
    }) as typeof bus.emit

    try {
      await loop.execute(AgentName.PLANNER, 'task', 'stub')
    } finally {
      bus.emit = originalEmit as typeof bus.emit
    }

    assert.deepStrictEqual(
      workflowEmitted,
      [],
      `Runtime must not emit WORKFLOW_* events. Offenders: ${workflowEmitted.join(', ')}`,
    )
  })
})
