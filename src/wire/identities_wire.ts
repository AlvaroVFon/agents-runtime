import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Tool } from '@core/tool/tool_interface.js'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'
import { PushIdentityTool } from '@core/tool/push_identity_tool.js'
import { PopIdentityTool } from '@core/tool/pop_identity_tool.js'
import { LoadIdentitySectionTool } from '@core/tool/load_identity_section_tool.js'
import { FileIdentityRegistry } from '@adapters/identities/file_identity_registry.js'
import type { IdentityRegistry } from '@core/identities/identity_registry_interface.js'
import type { ConfigService } from '@core/config/config_interface.js'
import { IdentityContext } from '@core/identities/identity_context.js'

export interface IdentitiesArtifacts {
  registry: IdentityRegistry
  tools: Tool[]
  catalog: string
  identityContext: IdentityContext
}

export class IdentitiesWire {
  constructor(
    private readonly config: ConfigService,
    private readonly paths: RuntimePaths,
  ) {}

  initialize(): IdentitiesArtifacts {
    const configured = this.config.get('identitiesDir')
    const identitiesDir =
      configured && configured !== this.paths.identitiesDir ? configured : this.paths.identitiesDir
    const registry = new FileIdentityRegistry(identitiesDir)
    const context = new IdentityContext()
    const tools: Tool[] = [
      new PushIdentityTool(registry, context),
      new PopIdentityTool(context),
      new LoadIdentitySectionTool(registry),
    ]
    const catalog = this.buildCatalogSync(identitiesDir)
    return { registry, tools, catalog, identityContext: context }
  }

  private buildCatalogSync(identitiesDir: string): string {
    const root = resolve(identitiesDir)

    let dirs: string[]
    try {
      dirs = readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
    } catch {
      return ''
    }

    const entries: string[] = []
    for (const dir of dirs) {
      const manifestPath = join(root, dir, 'identity.json')
      if (!existsSync(manifestPath)) continue
      try {
        const raw = readFileSync(manifestPath, 'utf-8')
        const m = JSON.parse(raw)
        if (typeof m.name === 'string' && m.name && typeof m.tagline === 'string') {
          entries.push(`- **${m.name}** — ${m.tagline}`)
        } else if (typeof m.name === 'string' && m.name) {
          entries.push(`- **${m.name}**`)
        }
      } catch {
        continue
      }
    }

    if (entries.length === 0) return ''

    return (
      '\n\nYou have access to specialized reasoning identities via `push_identity`. ' +
      'When a task matches a domain, push the relevant identity:\n' +
      entries.join('\n')
    )
  }
}
