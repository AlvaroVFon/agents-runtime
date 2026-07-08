export type IdentityRole = 'planner' | 'builder' | 'explorer' | 'general' | 'reviewer'

export interface IdentityManifest {
  name: string
  tagline: string
  description: string
  roleAffinity: IdentityRole[]
}

export interface IdentitySectionFile {
  filename: string
  content: string
}

export interface IdentitySection {
  name: string
  files: IdentitySectionFile[]
}

export interface IdentityValidationError {
  field: string
  message: string
}

export type IdentityValidationResult =
  | { ok: true; manifest: IdentityManifest }
  | { ok: false; errors: IdentityValidationError[] }

export interface IdentityStackEntry {
  name: string
  tagline: string
  description: string
  roleAffinity: IdentityRole[]
}
