import { BashTool } from '@/adapters/tools/system/bash.tool.js'
import { GrepTool } from '@/adapters/tools/system/grep.tool.js'
import { ListDirTool } from '@/adapters/tools/system/list_dir.tool.js'
import { ReadFileTool } from '@/adapters/tools/system/read_file.tool.js'
import { WriteFileTool } from '@/adapters/tools/system/write_file.tool.js'
import type { Tool } from '@/core/tool/tool.interface.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'

export class ToolsWire {
  private readonly tools: ToolRegistry = new ToolRegistry()

  constructor(private readonly identityTools: Tool[] = []) {}

  initialize(): ToolRegistry {
    const registry = this.tools
      .register(new BashTool())
      .register(new ReadFileTool())
      .register(new WriteFileTool())
      .register(new ListDirTool())
      .register(new GrepTool())

    for (const tool of this.identityTools) {
      registry.register(tool)
    }

    return registry
  }
}
