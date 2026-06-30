import { join, resolve } from 'node:path'
import type { IdentityRegistry } from '@/core/identities/identity_registry.interface.js'
import type {
  IdentityManifest,
  IdentitySection,
  IdentitySectionFile,
} from '@/core/identities/identity.types.js'
import { IdentityFileSystem } from './identity_filesystem.js'
import { IdentityManifestValidator } from '@/core/identities/identity_manifest_validator.js'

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
    return checks.filter((c) => c.has).map((c) => c.name)
  }

  async get(name: string): Promise<IdentityManifest> {
    const path = this.identityManifestPath(name)
    const raw = await this.readManifestOrThrow(name, path)
    const parsed = this.parseJsonOrThrow(name, raw)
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
      throw this.wrapWithContext(`Cannot list sections for identity '${name}'`, err)
    }
  }

  async getSection(name: string, section: string): Promise<IdentitySection> {
    const sectionDir = this.sectionDirPath(name, section)
    let filenames: string[]
    try {
      filenames = await this.fs.listMarkdownFiles(sectionDir)
    } catch (err) {
      throw this.wrapWithContext(`Section '${section}' not found for identity '${name}'`, err)
    }
    const files: IdentitySectionFile[] = []
    for (const filename of filenames) {
      const content = await this.fs.readTextFile(join(sectionDir, filename))
      files.push({ filename, content })
    }
    return { name: section, files }
  }

  private async readManifestOrThrow(name: string, path: string): Promise<string> {
    try {
      return await this.fs.readTextFile(path)
    } catch (err) {
      throw this.wrapWithContext(`Identity '${name}' not found at '${path}'`, err)
    }
  }

  private parseJsonOrThrow(name: string, raw: string): unknown {
    try {
      return JSON.parse(raw)
    } catch (err) {
      throw this.wrapWithContext(`Identity '${name}' has malformed JSON`, err)
    }
  }

  private identityManifestPath(name: string): string {
    return join(this.rootDir, name, IDENTITY_MANIFEST_FILENAME)
  }

  private sectionDirPath(name: string, section: string): string {
    return join(this.rootDir, name, section)
  }

  private wrapWithContext(context: string, err: unknown): Error {
    const message = err instanceof Error ? err.message : String(err)
    return new Error(`${context}: ${message}`)
  }
}
