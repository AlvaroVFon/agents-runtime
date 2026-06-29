import type { Tool } from './tool.interface.js'

export class ToolRegistry {
  private readonly tools = new Map<string, Tool>()

  register(tool: Tool): this {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool '${tool.name}' is already registered`)
    }
    this.tools.set(tool.name, tool)
    return this
  }

  get(name: string): Tool {
    const tool = this.tools.get(name)
    if (!tool) throw new Error(`Tool '${name}' not found`)
    return tool
  }

  getAll(): Tool[] {
    return Array.from(this.tools.values())
  }
}
