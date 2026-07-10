import type { Tool } from '@core/tool/tool_interface.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@core/tool/types.js'
import { ToolDescription, ToolName } from '@core/tool/tool_types.js'
import type { IdentityRegistry } from '@core/identities/identity_registry_interface.js'

interface LoadIdentitySectionArgs {
  name: string
  section: string
}

export class LoadIdentitySectionTool implements Tool {
  readonly name = ToolName.LOAD_IDENTITY_SECTION
  readonly description = ToolDescription.LOAD_IDENTITY_SECTION
  readonly parameters: ToolParameters = {
    properties: {
      name: {
        type: 'string',
        description: "Name of the identity (e.g. 'senior-debugger').",
      },
      section: {
        type: 'string',
        description: "Section to load (e.g. 'principles', 'anti-patterns', 'examples').",
      },
    },
    required: ['name', 'section'],
  }

  constructor(private readonly registry: IdentityRegistry) {}

  parse(args: Record<string, unknown>): ValidationResult<LoadIdentitySectionArgs> {
    const name = args['name']
    const section = args['section']

    if (typeof name !== 'string' || name.length === 0) {
      return { ok: false, error: '"name" must be a non-empty string' }
    }
    if (typeof section !== 'string' || section.length === 0) {
      return { ok: false, error: '"section" must be a non-empty string' }
    }

    return { ok: true, args: { name, section } }
  }

  safe(args: LoadIdentitySectionArgs): ValidationResult<LoadIdentitySectionArgs> {
    return { ok: true, args }
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    if (signal?.aborted) {
      return { toolCallId, output: 'Error: Tool execution was aborted' }
    }

    const parsed = this.parse(args)
    if (!parsed.ok) {
      return { toolCallId, output: `Error: ${parsed.error}` }
    }
    const safe = this.safe(parsed.args)
    if (!safe.ok) {
      return { toolCallId, output: `Error: ${safe.error}` }
    }
    return this.run(safe.args, toolCallId)
  }

  private async run(args: LoadIdentitySectionArgs, toolCallId: string): Promise<ToolResult> {
    try {
      const section = await this.registry.getSection(args.name, args.section)
      if (section.files.length === 0) {
        return {
          toolCallId,
          output: `# Section: ${args.section} of ${args.name}\n\n(empty — no markdown files in this section)`,
        }
      }

      const blocks = section.files.map((f) => `## ${f.filename}\n\n${f.content.trimEnd()}`)

      const output = [`# Section: ${args.section} of ${args.name}`, '', ...blocks].join('\n\n')

      return { toolCallId, output }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }
}
