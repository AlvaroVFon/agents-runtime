import type { Tool } from './tool.js'

export class ToolRegistry {
  private readonly tools = new Map<string, Tool<unknown>>()

  register<TArgs>(tool: Tool<TArgs>): this {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool '${tool.name}' is already registered`)
    }
    this.tools.set(tool.name, tool)
    return this
  }

  get(name: string): Tool<unknown> {
    const tool = this.tools.get(name)
    if (!tool) throw new Error(`Tool '${name}' not found`)
    return tool
  }

  getAll(): Tool<unknown>[] {
    return Array.from(this.tools.values())
  }
}
