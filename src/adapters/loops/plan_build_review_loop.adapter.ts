import type { Loop } from '@/core/loop/loop.interface.js'
import type { Runtime } from '@/core/runtime/runtime.js'
import { StopReason, type RuntimeResult } from '@/core/runtime/runtime.interfaces.js'
import { AgentName } from '@/core/agent/agent.types.js'
import type { PlanOutput, ReviewOutput } from '@/core/agent/agent_output.types.js'

export class PlanBuildReviewLoop implements Loop {
  constructor(
    private readonly runtime: Runtime,
    private readonly maxReviewCycles = 3,
  ) {}

  async execute(_agentName: string, task: string, modelId?: string): Promise<RuntimeResult> {
    this.runtime.start(
      AgentName.PLANNER,
      `Create a structured plan with clear steps for the following task:\n\n${task}`,
      modelId,
    )

    const plan = await this.runStage<PlanOutput>()
    if (plan === null) {
      return this.runtime.finish(StopReason.ERROR)
    }

    let lastBuildOutput = ''
    let feedback = ''

    for (let cycle = 0; cycle < this.maxReviewCycles; cycle++) {
      const buildTask = feedback
        ? `The reviewer gave this feedback on your previous attempt:\n\n${feedback}\n\nImplement the plan fixing the issues mentioned:\n\n${JSON.stringify(plan, null, 2)}\n\nTask:\n${task}`
        : `Implement the following plan step by step. Use the available tools to complete each step:\n\n${JSON.stringify(plan, null, 2)}\n\nTask:\n${task}`

      this.runtime.switchAgent(AgentName.BUILDER, buildTask)
      const buildOutput = await this.runStageToEnd()
      if (buildOutput === null) {
        return this.runtime.finish(StopReason.ERROR)
      }
      lastBuildOutput = buildOutput

      this.runtime.switchAgent(
        AgentName.REVIEWER,
        `Review this implementation against the original plan:\n\nImplementation:\n${buildOutput}\n\nPlan:\n${JSON.stringify(plan, null, 2)}\n\nOriginal task:\n${task}\n\nDecide if this implementation meets the requirements and approve or provide specific, actionable feedback for what needs to be fixed.`,
      )

      const review = await this.runStage<ReviewOutput>()
      if (review === null) {
        return this.runtime.finish(StopReason.ERROR)
      }

      if (review.approved) {
        return this.runtime.finish(StopReason.COMPLETED, buildOutput)
      }

      feedback = review.feedback
    }

    return this.runtime.finish(StopReason.MAX_ITERATIONS, lastBuildOutput)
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
