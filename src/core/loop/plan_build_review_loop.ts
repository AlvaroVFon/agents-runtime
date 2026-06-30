import { randomUUID } from 'node:crypto'
import type { Loop } from '@core/loop/loop_interface.js'
import type { Runtime } from '@core/runtime/runtime.js'
import { StopReason, type RuntimeResult } from '@core/runtime/runtime_interfaces.js'
import { AgentName } from '@core/agent/agent_types.js'
import type { PlanOutput, ReviewOutput } from '@core/agent/agent_output_types.js'
import type { EventBus, EventContext } from '@core/events/event_bus_interface.js'
import { EventType } from '@core/events/types.js'

const NOOP_BUS: EventBus = {
  emit: () => {},
  on: () => ({ [Symbol.dispose]: () => {} }),
  once: () => ({ [Symbol.dispose]: () => {} }),
  off: () => {},
  removeAllListeners: () => {},
  getStore: () => undefined,
}

export class PlanBuildReviewLoop implements Loop {
  constructor(
    private readonly runtime: Runtime,
    private readonly maxReviewCycles = 3,
    private readonly eventBus: EventBus = NOOP_BUS,
  ) {}

  async execute(_agentName: string, task: string, modelId?: string): Promise<RuntimeResult> {
    const workflowId = randomUUID()
    const eventContext: EventContext = {
      traceId: workflowId,
      sessionId: this.runtime.getSessionId(),
    }

    this.eventBus.emit(EventType.WORKFLOW_START, { workflowId }, eventContext)

    try {
      this.runtime.start(
        AgentName.PLANNER,
        `Create a structured plan with clear steps for the following task:\n\n${task}`,
        modelId,
      )

      this.eventBus.emit(EventType.WORKFLOW_STEP_START, { workflowId, step: 'plan' }, eventContext)
      const plan = await this.runStage<PlanOutput>()
      if (plan === null || plan.steps === undefined) {
        this.eventBus.emit(
          EventType.WORKFLOW_ERROR,
          { workflowId, error: new Error('Planner did not produce a parseable plan') },
          eventContext,
        )
        return this.runtime.finish(StopReason.ERROR)
      }
      this.eventBus.emit(
        EventType.WORKFLOW_STEP_DONE,
        { workflowId, step: 'plan', result: `plan ready (${plan.steps.length} steps)` },
        eventContext,
      )

      let lastBuildOutput = ''
      let feedback = ''

      for (let cycle = 0; cycle < this.maxReviewCycles; cycle++) {
        const buildTask = feedback
          ? `The reviewer gave this feedback on your previous attempt:\n\n${feedback}\n\nImplement the plan fixing the issues mentioned:\n\n${JSON.stringify(plan, null, 2)}\n\nTask:\n${task}`
          : `Implement the following plan step by step. Use the available tools to complete each step:\n\n${JSON.stringify(plan, null, 2)}\n\nTask:\n${task}`

        this.runtime.switchAgent(AgentName.BUILDER, buildTask)
        this.eventBus.emit(
          EventType.WORKFLOW_STEP_START,
          { workflowId, step: 'build' },
          eventContext,
        )
        const buildOutput = await this.runStageToEnd()
        if (buildOutput === null) {
          this.eventBus.emit(
            EventType.WORKFLOW_ERROR,
            { workflowId, error: new Error('Builder did not produce a parseable output') },
            eventContext,
          )
          return this.runtime.finish(StopReason.ERROR)
        }
        lastBuildOutput = buildOutput
        this.eventBus.emit(
          EventType.WORKFLOW_STEP_DONE,
          { workflowId, step: 'build', result: `build output (${buildOutput.length} chars)` },
          eventContext,
        )

        this.runtime.switchAgent(
          AgentName.REVIEWER,
          `Review this implementation against the original plan:\n\nImplementation:\n${buildOutput}\n\nPlan:\n${JSON.stringify(plan, null, 2)}\n\nOriginal task:\n${task}\n\nDecide if this implementation meets the requirements and approve or provide specific, actionable feedback for what needs to be fixed.`,
        )
        this.eventBus.emit(
          EventType.WORKFLOW_STEP_START,
          { workflowId, step: 'review' },
          eventContext,
        )
        const review = await this.runStage<ReviewOutput>()
        if (review === null) {
          this.eventBus.emit(
            EventType.WORKFLOW_ERROR,
            { workflowId, error: new Error('Reviewer did not produce a parseable verdict') },
            eventContext,
          )
          return this.runtime.finish(StopReason.ERROR)
        }
        this.eventBus.emit(
          EventType.WORKFLOW_STEP_DONE,
          {
            workflowId,
            step: 'review',
            result: review.approved
              ? 'approved'
              : `rejected (${review.feedback?.length ?? 0} chars feedback)`,
          },
          eventContext,
        )

        if (review.approved) {
          this.eventBus.emit(
            EventType.WORKFLOW_COMPLETE,
            { workflowId, totalSteps: 3 + cycle * 3 },
            eventContext,
          )
          return this.runtime.finish(StopReason.COMPLETED, buildOutput)
        }

        feedback = review.feedback
      }

      this.eventBus.emit(
        EventType.WORKFLOW_COMPLETE,
        { workflowId, totalSteps: 3 * this.maxReviewCycles },
        eventContext,
      )
      return this.runtime.finish(StopReason.MAX_ITERATIONS, lastBuildOutput)
    } catch (err) {
      this.eventBus.emit(
        EventType.WORKFLOW_ERROR,
        {
          workflowId,
          error: err instanceof Error ? err : new Error(String(err)),
        },
        eventContext,
      )
      throw err
    }
  }

  private async runStage<T>(): Promise<T | null> {
    const raw = await this.runStageToEnd()
    if (raw === null) return null
    try {
      return JSON.parse(raw) as T
    } catch {
      return null
    }
  }

  private async runStageToEnd(): Promise<string | null> {
    let shouldContinue = true
    while (shouldContinue) {
      const result = await this.runtime.step()
      if (result.stopReason === StopReason.COMPLETED) {
        shouldContinue = false
      } else if (result.stopReason !== null) {
        return null
      } else {
        shouldContinue = result.shouldContinue
      }
    }

    return this.runtime.getParsedOutput()
  }
}
