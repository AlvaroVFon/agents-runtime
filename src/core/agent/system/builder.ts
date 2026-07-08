import type { SystemPromptSection } from '@core/agent/system/types.js'

export class SystemPromptBuilder {
  private readonly sections: SystemPromptSection[] = []

  add(order: number, content: string): this {
    this.sections.push({ order, content })
    return this
  }

  build(base: string): string {
    const sorted = [...this.sections].sort((a, b) => a.order - b.order)
    const injections = sorted.map((s) => s.content).join('')
    return base + injections
  }
}
