import { join, resolve } from 'node:path'
import type { IdentityRegistry } from '@/core/identities/identity_registry.interface.js'
import type {
  IdentityManifest,
  IdentitySection,
  IdentitySectionFile,
} from '@/core/identities/identity.types.js'
import { IdentityFileSystem } from './identity_filesystem.js'
import { IdentityManifestValidator } from './identity_manifest_validator.js'

const IDENTITY_MANIFEST_FILENAME = 'identity.json'

export class FileIdentityRegistry implements IdentityRegistry {
  private readonly rootDir: string
  private readonly fs: IdentityFileSystem
  private readonly validator: IdentityManifestValidator

  constructor(
    rootDir: string,
    fs: IdentityFileSystem = new IdentityFileSystem(),
    validator: IdentityManifestValidator = new IdentityManifestValidator(),
  ) {
    this.rootDir = resolve(rootDir)
    this.fs = fs
    this.validator = validator
  }

  async list(): Promise<string[]> {
    const dirs = await this.fs.listDirectories(this.rootDir)
    const checks = await Promise.all(
      dirs.map(async (name) => ({
        name,
        has: await this.fs.exists(this.identityManifestPath(name)),
      })),
    )
    return checks
      .filter((c) => c.has)
      .map((c) => c.name)
      .sort()
  }

  async get(name: string): Promise<IdentityManifest> {
    const path = this.identityManifestPath(name)
    let raw: string
    try {
      raw = await this.fs.readTextFile(path)
    } catch (err) {
      const inner = err instanceof Error ? err.message : String(err)
      throw new Error(`Identity '${name}' not found at '${path}': ${inner}`)
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (err) {
      throw new Error(`Identity '${name}' has malformed JSON: ${this.formatError(err)}`)
    }

    const result = this.validator.validate(parsed, name)
    if (!result.ok) {
      const messages = result.errors.map((e) => `${e.field}: ${e.message}`).join('; ')
      throw new Error(`Identity '${name}' validation failed: ${messages}`)
    }

    return result.manifest
  }

  async listSections(name: string): Promise<string[]> {
    try {
      return await this.fs.listDirectories(join(this.rootDir, name))
    } catch (err) {
      const inner = err instanceof Error ? err.message : String(err)
      throw new Error(`Cannot list sections for identity '${name}': ${inner}`)
    }
  }

  async getSection(name: string, section: string): Promise<IdentitySection> {
    const sectionDir = this.sectionDirPath(name, section)
    let filenames: string[]
    try {
      filenames = await this.fs.listMarkdownFiles(sectionDir)
    } catch (err) {
      const inner = err instanceof Error ? err.message : String(err)
      throw new Error(`Section '${section}' not found for identity '${name}': ${inner}`)
    }
    const files: IdentitySectionFile[] = []
    for (const filename of filenames) {
      const content = await this.fs.readTextFile(join(sectionDir, filename))
      files.push({ filename, content })
    }
    return { name: section, files }
  }

  private identityManifestPath(name: string): string {
    return join(this.rootDir, name, IDENTITY_MANIFEST_FILENAME)
  }

  private sectionDirPath(name: string, section: string): string {
    return join(this.rootDir, name, section)
  }

  private formatError(err: unknown): string {
    return err instanceof Error ? err.message : String(err)
  }
}
