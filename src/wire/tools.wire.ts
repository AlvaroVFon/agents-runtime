import { BashTool } from '@/adapters/tools/system/bash.tool.js'
import { GrepTool } from '@/adapters/tools/system/grep.tool.js'
import { ListDirTool } from '@/adapters/tools/system/list_dir.tool.js'
import { ReadFileTool } from '@/adapters/tools/system/read_file.tool.js'
import { WriteFileTool } from '@/adapters/tools/system/write_file.tool.js'
import { ToolRegistry } from '@/core/tool/tool_registry.js'

export class ToolsWire {
  private readonly tools: ToolRegistry = new ToolRegistry()

  constructor() {}

  initialize(): ToolRegistry {
    return this.tools
      .register(new BashTool())
      .register(new ReadFileTool())
      .register(new WriteFileTool())
      .register(new ListDirTool())
      .register(new GrepTool())
  }
}
