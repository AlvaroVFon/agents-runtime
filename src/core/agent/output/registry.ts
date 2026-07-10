import type { OutputStrategy } from '@core/agent/output/strategy_interface.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { PlanOutputStrategy } from '@core/agent/output/strategies/plan_output_strategy.js'
import { ReviewOutputStrategy } from '@core/agent/output/strategies/review_output_strategy.js'
import { GeneralOutputStrategy } from '@core/agent/output/strategies/general_output_strategy.js'
import { RouteOutputStrategy } from '@core/agent/output/strategies/route_output_strategy.js'
import { OrchestrationOutputStrategy } from '@core/agent/output/strategies/orchestration_output_strategy.js'

export class OutputStrategiesRegistry {
  private strategies = new Map<OutputKind, OutputStrategy>()

  constructor() {
    this.register(OutputKind.PLAN, new PlanOutputStrategy())
    this.register(OutputKind.REVIEW, new ReviewOutputStrategy())
    this.register(OutputKind.GENERAL, new GeneralOutputStrategy())
    this.register(OutputKind.ROUTE, new RouteOutputStrategy())
    this.register(OutputKind.ORCHESTRATION, new OrchestrationOutputStrategy())
  }

  register(kind: OutputKind, strategy: OutputStrategy): this {
    this.strategies.set(kind, strategy)
    return this
  }

  get(kind: OutputKind): OutputStrategy | undefined {
    return this.strategies.get(kind)
  }

  getAll(): OutputStrategy[] {
    return Array.from(this.strategies.values())
  }
}
