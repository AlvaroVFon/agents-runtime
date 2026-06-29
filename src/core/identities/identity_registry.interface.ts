import type { IdentityManifest, IdentitySection } from './identity.types.js'

export interface IdentityRegistry {
  list(): Promise<string[]>
  get(name: string): Promise<IdentityManifest>
  listSections(name: string): Promise<string[]>
  getSection(name: string, section: string): Promise<IdentitySection>
}
