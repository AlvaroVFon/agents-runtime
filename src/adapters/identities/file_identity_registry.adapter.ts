import { opendir, readFile } from 'node:fs/promises'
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

  constructor(rootDir: string) {
    this.rootDir = resolve(rootDir)
  }

  async list(): Promise<string[]> {
    let dir: Awaited<ReturnType<typeof opendir>>
    try {
      dir = await opendir(this.rootDir)
    } catch (err) {
      throw new Error(
        `Cannot read identities root directory '${this.rootDir}': ${formatError(err)}`,
      )
    }

    const names: string[] = []
    for await (const entry of dir) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const manifestPath = join(this.rootDir, entry.name, IDENTITY_MANIFEST_FILENAME)
      try {
        await readFile(manifestPath)
        names.push(entry.name)
      } catch {
        // No identity.json — not an identity directory, skip silently
      }
    }

    return names.sort()
  }

  async get(name: string): Promise<IdentityManifest> {
    const manifestPath = join(this.rootDir, name, IDENTITY_MANIFEST_FILENAME)
    let raw: string
    try {
      raw = await readFile(manifestPath, 'utf-8')
    } catch (err) {
      throw new Error(`Identity '${name}' not found at '${manifestPath}': ${formatError(err)}`)
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch (err) {
      throw new Error(`Identity '${name}' has malformed JSON: ${formatError(err)}`)
    }

    const result = validateIdentityManifest(parsed, name)
    if (!result.ok) {
      const messages = result.errors.map((e) => `${e.field}: ${e.message}`).join('; ')
      throw new Error(`Identity '${name}' validation failed: ${messages}`)
    }

    return result.manifest
  }

  async listSections(name: string): Promise<string[]> {
    const identityDir = join(this.rootDir, name)
    let dir: Awaited<ReturnType<typeof opendir>>
    try {
      dir = await opendir(identityDir)
    } catch (err) {
      throw new Error(
        `Cannot list sections for identity '${name}' at '${identityDir}': ${formatError(err)}`,
      )
    }

    const names: string[] = []
    for await (const entry of dir) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        names.push(entry.name)
      }
    }

    return names.sort()
  }

  async getSection(name: string, section: string): Promise<IdentitySection> {
    const sectionDir = join(this.rootDir, name, section)
    let dir: Awaited<ReturnType<typeof opendir>>
    try {
      dir = await opendir(sectionDir)
    } catch (err) {
      throw new Error(
        `Section '${section}' not found for identity '${name}' at '${sectionDir}': ${formatError(err)}`,
      )
    }

    const filenames: string[] = []
    for await (const entry of dir) {
      if (entry.isFile()) {
        filenames.push(entry.name)
      }
    }

    const mdFilenames = filenames.filter((f) => f.endsWith('.md')).sort()
    const files: IdentitySectionFile[] = []
    for (const filename of mdFilenames) {
      const content = await readFile(join(sectionDir, filename), 'utf-8')
      files.push({ filename, content })
    }

    return { name: section, files }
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

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
