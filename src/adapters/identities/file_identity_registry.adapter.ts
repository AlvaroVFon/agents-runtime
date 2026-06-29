import { join, resolve } from 'node:path'
import type { IdentityRegistry } from '@/core/identities/identity_registry.interface.js'
import type {
  IdentityManifest,
  IdentityRole,
  IdentitySection,
  IdentitySectionFile,
  IdentityValidationError,
  IdentityValidationResult,
} from '@/core/identities/identity.types.js'
import { IdentityFileSystem } from './identity_filesystem.js'

const VALID_ROLES: readonly IdentityRole[] = [
  'planner',
  'builder',
  'explorer',
  'general',
  'reviewer',
]

const IDENTITY_MANIFEST_FILENAME = 'identity.json'

export class FileIdentityRegistry implements IdentityRegistry {
  private readonly rootDir: string
  private readonly fs: IdentityFileSystem

  constructor(rootDir: string, fs: IdentityFileSystem = new IdentityFileSystem()) {
    this.rootDir = resolve(rootDir)
    this.fs = fs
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

    const result = validateIdentityManifest(parsed, name)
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

export function validateIdentityManifest(
  raw: unknown,
  expectedName: string,
): IdentityValidationResult {
  if (typeof raw !== 'object' || raw === null) {
    return {
      ok: false,
      errors: [{ field: 'root', message: 'must be a JSON object' }],
    }
  }

  const obj = raw as Record<string, unknown>
  const errors: IdentityValidationError[] = []

  const name = obj['name']
  if (typeof name !== 'string' || name.length === 0) {
    errors.push({ field: 'name', message: 'must be a non-empty string' })
  } else if (name !== expectedName) {
    errors.push({
      field: 'name',
      message: `must match directory name '${expectedName}'`,
    })
  }

  const tagline = obj['tagline']
  if (typeof tagline !== 'string' || tagline.length === 0) {
    errors.push({ field: 'tagline', message: 'must be a non-empty string' })
  }

  const description = obj['description']
  if (typeof description !== 'string' || description.length === 0) {
    errors.push({ field: 'description', message: 'must be a non-empty string' })
  }

  const roleAffinity = obj['roleAffinity']
  if (!Array.isArray(roleAffinity)) {
    errors.push({ field: 'roleAffinity', message: 'must be an array of role strings' })
  } else if (roleAffinity.length === 0) {
    errors.push({ field: 'roleAffinity', message: 'must contain at least one role' })
  } else {
    for (let i = 0; i < roleAffinity.length; i++) {
      const role = roleAffinity[i]
      if (typeof role !== 'string' || !VALID_ROLES.includes(role as IdentityRole)) {
        errors.push({
          field: `roleAffinity[${i}]`,
          message: `must be one of: ${VALID_ROLES.join(', ')}`,
        })
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    manifest: {
      name: name as string,
      tagline: tagline as string,
      description: description as string,
      roleAffinity: roleAffinity as IdentityRole[],
    },
  }
}
