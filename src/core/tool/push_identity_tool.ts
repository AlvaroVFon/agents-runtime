import type { Tool } from '@core/tool/tool_interface.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@core/tool/types.js'
import { ToolDescription, ToolName } from '@core/tool/tool_types.js'
import type { IdentityRegistry } from '@core/identities/identity_registry_interface.js'
import type { IdentityContext } from '@core/identities/identity_context.js'

type PushIdentityArgs = { mode: 'catalog' } | { mode: 'profile'; name: string }

export class PushIdentityTool implements Tool {
  readonly name = ToolName.PUSH_IDENTITY
  readonly description = ToolDescription.PUSH_IDENTITY
  readonly parameters: ToolParameters = {
    properties: {
      name: {
        type: 'string',
        description:
          "Name of the identity to push (e.g. 'senior-debugger'). Omit to list available identities.",
      },
    },
  }

  constructor(
    private readonly registry: IdentityRegistry,
    private readonly context: IdentityContext,
  ) {}

  parse(args: Record<string, unknown>): ValidationResult<PushIdentityArgs> {
    const name = args['name']
    if (name === undefined) {
      return { ok: true, args: { mode: 'catalog' } }
    }
    if (typeof name !== 'string') {
      return { ok: false, error: '"name" must be a string' }
    }
    if (name.length === 0) {
      return { ok: false, error: '"name" must not be empty when provided' }
    }
    return { ok: true, args: { mode: 'profile', name } }
  }

  safe(args: PushIdentityArgs): ValidationResult<PushIdentityArgs> {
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

  private async run(args: PushIdentityArgs, toolCallId: string): Promise<ToolResult> {
    try {
      const output =
        args.mode === 'catalog'
          ? await this.formatCatalog()
          : await this.pushAndFormatProfile(args.name)
      return { toolCallId, output }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }

  private async formatCatalog(): Promise<string> {
    const names = await this.registry.list()
    if (names.length === 0) {
      return '# Available identities\n\n(none — the identities/ directory is empty)'
    }

    const entries: string[] = []
    for (const name of names) {
      const manifest = await this.registry.get(name)
      entries.push(`- **${manifest.name}** — ${manifest.tagline}`)
    }

    return [
      '# Available identities',
      '',
      ...entries,
      '',
      '→ Call `push_identity` with name="<one of the above>" to push a profile onto the stack.',
    ].join('\n')
  }

  private async pushAndFormatProfile(name: string): Promise<string> {
    const manifest = await this.registry.get(name)
    const sections = await this.registry.listSections(name)

    this.context.push({
      name: manifest.name,
      tagline: manifest.tagline,
      description: manifest.description,
      roleAffinity: manifest.roleAffinity,
    })

    const lines: string[] = [`✓ Pushed **${manifest.name}** — ${manifest.tagline}`, '']

    if (sections.length > 0) {
      lines.push('## Available sections', '')
      for (const section of sections) {
        lines.push(`- ${section}`)
      }
      lines.push('')
    }

    lines.push(
      '→ Call `load_identity_section` with name="' +
        manifest.name +
        '" and section="<name>" to load a section.',
    )

    return lines.join('\n')
  }
}
