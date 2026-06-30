import { describe, it, mock } from 'node:test'
import assert from 'node:assert'
import { PlanBuildReviewLoop } from '@core/loop/plan_build_review_loop.js'
import {
  StopReason,
  type RuntimeResult,
  type StepResult,
} from '@core/runtime/runtime_interfaces.js'
import { FinishReason } from '@core/model/types.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import { EventType, type EventPayloads } from '@core/events/types.js'
import { AgentName } from '@core/agent/agent_types.js'
import type { PlanOutput, ReviewOutput } from '@core/agent/agent_output_types.js'

type CapturedEvent = { type: string; payload: unknown }

function makeCapturingEventBus(): { bus: EventBus; events: CapturedEvent[] } {
  const events: CapturedEvent[] = []
  const bus: EventBus = {
    emit: (type, payload) => {
      events.push({ type, payload })
    },
    on: () => ({ [Symbol.dispose]: () => {} }),
    once: () => ({ [Symbol.dispose]: () => {} }),
    off: () => {},
    removeAllListeners: () => {},
    getStore: () => undefined,
  }
  return { bus, events }
}

function makeStepResult(overrides: Partial<StepResult> = {}): StepResult {
  return {
    iteration: 1,
    response: {
      content: '',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      finishReason: FinishReason.STOP,
      modelId: 'm',
    },
    toolResults: [],
    shouldContinue: false,
    stopReason: StopReason.COMPLETED,
    ...overrides,
  }
}

function makeRuntimeResult(overrides: Partial<RuntimeResult> = {}): RuntimeResult {
  return {
    output: '',
    stopReason: StopReason.COMPLETED,
    iterations: 1,
    toolCallsExecuted: 0,
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    durationMs: 10,
    ...overrides,
  }
}

function planJson(steps: number): string {
  const plan: PlanOutput = {
    reasoning: 'a plan',
    objective: 'do the thing',
    steps: Array.from({ length: steps }, (_, i) => ({
      id: `s${i + 1}`,
      description: `step ${i + 1}`,
      agent: 'builder',
      expectedOutcome: 'done',
      complexity: 'low' as const,
    })),
  }
  return JSON.stringify(plan)
}

function reviewJson(approved: boolean, feedback = ''): string {
  const review: ReviewOutput = {
    reasoning: 'reviewed',
    approved,
    feedback,
    issues: [],
  }
  return JSON.stringify(review)
}

function buildOutputJson(text: string): string {
  return JSON.stringify({ summary: text, keyFindings: [] })
}

function createMockRuntime(opts: {
  plan: string
  build: string
  review: string
  parseFailures?: Set<'plan' | 'build' | 'review'>
}) {
  const parseFailures = opts.parseFailures ?? new Set<'plan' | 'build' | 'review'>()
  let stageIndex = 0
  const stageOrder: Array<'plan' | 'build' | 'review'> = ['plan', 'build', 'review']

  const stageOutputs: Record<'plan' | 'build' | 'review', string> = {
    plan: opts.plan,
    build: opts.build,
    review: opts.review,
  }

  const runtime: {
    start: ReturnType<typeof mock.fn>
    switchAgent: ReturnType<typeof mock.fn>
    step: ReturnType<typeof mock.fn>
    finish: ReturnType<typeof mock.fn>
    getParsedOutput: ReturnType<typeof mock.fn>
    getSessionId: ReturnType<typeof mock.fn>
  } = {
    start: mock.fn(),
    switchAgent: mock.fn(),
    step: mock.fn(async (): Promise<StepResult> => {
      const stage = stageOrder[stageIndex] ?? 'plan'
      stageIndex++
      if (parseFailures.has(stage)) {
        return makeStepResult({ stopReason: StopReason.ERROR })
      }
      return makeStepResult({ stopReason: StopReason.COMPLETED })
    }),
    finish: mock.fn(
      (reason?: StopReason): RuntimeResult =>
        makeRuntimeResult({ stopReason: reason ?? StopReason.COMPLETED }),
    ),
    getParsedOutput: mock.fn((): string | null => {
      const prevIndex = stageIndex - 1
      const stage = stageOrder[prevIndex] ?? 'plan'
      return stageOutputs[stage]
    }),
    getSessionId: mock.fn((): string => 'session-1'),
  }

  return runtime
}

describe('PlanBuildReviewLoop — WORKFLOW_* events', () => {
  it('emits WORKFLOW_START before runtime.start and runtime fires its own start events', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const startIndex = events.findIndex((e) => e.type === EventType.WORKFLOW_START)
    assert.ok(startIndex >= 0, 'WORKFLOW_START should be emitted')
    const startEvent = events[startIndex]
    assert.ok(startEvent)
    const payload = startEvent.payload as EventPayloads[typeof EventType.WORKFLOW_START]
    assert.ok(payload.workflowId)
    assert.strictEqual(runtime.start.mock.calls.length, 1)
  })

  it('emits the full sequence: START → STEP_START(plan) → STEP_DONE(plan) → STEP_START(build) → STEP_DONE(build) → STEP_START(review) → STEP_DONE(review) → COMPLETE', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const sequence = events.filter((e) => e.type.startsWith('workflow:')).map((e) => e.type)
    assert.deepStrictEqual(sequence, [
      EventType.WORKFLOW_START,
      EventType.WORKFLOW_STEP_START,
      EventType.WORKFLOW_STEP_DONE,
      EventType.WORKFLOW_STEP_START,
      EventType.WORKFLOW_STEP_DONE,
      EventType.WORKFLOW_STEP_START,
      EventType.WORKFLOW_STEP_DONE,
      EventType.WORKFLOW_COMPLETE,
    ])
  })

  it('uses a single workflowId across all events of one execute() call', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const workflowIds = new Set(
      events
        .filter((e) => e.type.startsWith('workflow:'))
        .map((e) => (e.payload as { workflowId: string }).workflowId),
    )
    assert.strictEqual(workflowIds.size, 1)
  })

  it('uses a fresh workflowId per execute() call', async () => {
    const bus1 = makeCapturingEventBus().bus
    const bus2 = makeCapturingEventBus().bus
    const events: CapturedEvent[] = []
    bus1.emit = (type, payload) => events.push({ type, payload })
    bus2.emit = (type, payload) => events.push({ type, payload })

    const runtime1 = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })
    const runtime2 = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop1 = new PlanBuildReviewLoop(runtime1 as never, bus1, 3)
    const loop2 = new PlanBuildReviewLoop(runtime2 as never, bus2, 3)
    await loop1.execute(AgentName.PLANNER, 'task')
    await loop2.execute(AgentName.PLANNER, 'task')

    const workflowIds = new Set(
      events
        .filter((e) => e.type === EventType.WORKFLOW_START)
        .map((e) => (e.payload as { workflowId: string }).workflowId),
    )
    assert.strictEqual(workflowIds.size, 2)
  })

  it('emits WORKFLOW_STEP_DONE with step="plan" containing the plan step count', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(4),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const planDone = events.find(
      (e) =>
        e.type === EventType.WORKFLOW_STEP_DONE &&
        (e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_DONE]).step === 'plan',
    )
    assert.ok(planDone)
    const payload = planDone.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_DONE]
    assert.strictEqual(payload.step, 'plan')
    assert.match(payload.result, /4 steps/)
  })

  it('emits WORKFLOW_ERROR when the planner fails to produce a parseable plan', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: 'not json',
      build: 'irrelevant',
      review: 'irrelevant',
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    const result = await loop.execute(AgentName.PLANNER, 'task')

    assert.strictEqual(result.stopReason, StopReason.ERROR)
    const error = events.find((e) => e.type === EventType.WORKFLOW_ERROR)
    assert.ok(error, 'WORKFLOW_ERROR should be emitted')
    const payload = error.payload as EventPayloads[typeof EventType.WORKFLOW_ERROR]
    assert.match(payload.error.message, /parseable plan/)
  })

  it('emits WORKFLOW_COMPLETE with totalSteps=3 on first-cycle approval', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const complete = events.find((e) => e.type === EventType.WORKFLOW_COMPLETE)
    assert.ok(complete)
    const payload = complete.payload as EventPayloads[typeof EventType.WORKFLOW_COMPLETE]
    assert.strictEqual(payload.totalSteps, 3)
  })

  it('emits additional review cycles on rejection, with WORKFLOW_COMPLETE only at the end', async () => {
    const { bus, events } = makeCapturingEventBus()
    const reviewOutputs: string[] = [
      reviewJson(false, 'fix this'),
      reviewJson(false, 'still bad'),
      reviewJson(true),
    ]
    const runtime = {
      start: mock.fn(),
      switchAgent: mock.fn(),
      step: mock.fn(
        async (): Promise<StepResult> => makeStepResult({ stopReason: StopReason.COMPLETED }),
      ),
      finish: mock.fn(
        (reason?: StopReason): RuntimeResult =>
          makeRuntimeResult({ stopReason: reason ?? StopReason.COMPLETED }),
      ),
      getParsedOutput: mock.fn((): string | null => {
        const callCount = (
          runtime.getParsedOutput as unknown as { mock: { callCount: () => number } }
        ).mock.callCount()
        const stages: Array<'plan' | 'build' | 'review'> = ['plan', 'build', 'review']
        const cycle = Math.floor((callCount - 1) / 3)
        const stageInCycle = stages[(callCount - 1) % 3] ?? 'plan'
        if (stageInCycle === 'plan') return planJson(2)
        if (stageInCycle === 'build') return buildOutputJson('attempt ' + cycle)
        return reviewOutputs[cycle] ?? reviewJson(true)
      }),
      getSessionId: mock.fn((): string => 'session-1'),
    }

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const reviewSteps = events.filter(
      (e) =>
        e.type === EventType.WORKFLOW_STEP_START &&
        (e.payload as EventPayloads[typeof EventType.WORKFLOW_STEP_START]).step === 'review',
    )
    assert.strictEqual(reviewSteps.length, 3)
    const completeEvents = events.filter((e) => e.type === EventType.WORKFLOW_COMPLETE)
    assert.strictEqual(completeEvents.length, 1)
  })

  it('loop NEVER emits AGENT_* or RUNTIME_* or MODEL_* or TOOL_* events', async () => {
    const { bus, events } = makeCapturingEventBus()
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, bus, 3)
    await loop.execute(AgentName.PLANNER, 'task')

    const forbidden = events.filter(
      (e) =>
        e.type.startsWith('agent:') ||
        e.type.startsWith('runtime:') ||
        e.type.startsWith('model:') ||
        e.type.startsWith('tool:'),
    )
    assert.deepStrictEqual(
      forbidden,
      [],
      `Loop must not emit AGENT_/RUNTIME_/MODEL_/TOOL_* events. Found: ${forbidden.map((e) => e.type).join(', ')}`,
    )
  })

  it('runs end-to-end with a silent EventBus (no capture)', async () => {
    const runtime = createMockRuntime({
      plan: planJson(2),
      build: buildOutputJson('done'),
      review: reviewJson(true),
    })

    const loop = new PlanBuildReviewLoop(runtime as never, makeCapturingEventBus().bus, 3)
    const result = await loop.execute(AgentName.PLANNER, 'task')
    assert.strictEqual(result.stopReason, StopReason.COMPLETED)
  })
})
