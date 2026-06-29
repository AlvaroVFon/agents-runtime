import type { Tool } from '@/core/tool/tool.interface.js'
import { AssumeIdentityTool } from '@/adapters/tools/system/assume_identity.tool.js'
import { LoadIdentitySectionTool } from '@/adapters/tools/system/load_identity_section.tool.js'
import { FileIdentityRegistry } from '@/adapters/identities/file_identity_registry.adapter.js'
import type { IdentityRegistry } from '@/core/identities/identity_registry.interface.js'
import type { ConfigService } from '@/core/config/config.interface.js'

export interface IdentitiesArtifacts {
  registry: IdentityRegistry
  tools: Tool[]
}

export class IdentitiesWire {
  constructor(private readonly config: ConfigService) {}

  initialize(): IdentitiesArtifacts {
    const registry = new FileIdentityRegistry(this.config.get('identitiesDir'))
    const tools: Tool[] = [new AssumeIdentityTool(registry), new LoadIdentitySectionTool(registry)]
    return { registry, tools }
  }
}
