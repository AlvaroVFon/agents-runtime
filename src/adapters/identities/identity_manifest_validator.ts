import type {
  IdentityManifest,
  IdentityRole,
  IdentityValidationError,
  IdentityValidationResult,
} from '@/core/identities/identity.types.js'

type FieldType = 'string' | 'string[]'

type FieldRule = {
  type: FieldType
  required: boolean
  minLength?: number
  perItemValidator?: (value: string) => true | string
}

type CrossFieldRule = {
  field: keyof IdentityManifest
  check: (raw: Record<string, unknown>, ctx: { expectedName: string }) => true | string
}

const VALID_ROLES: readonly IdentityRole[] = [
  'planner',
  'builder',
  'explorer',
  'general',
  'reviewer',
]

const IDENTITY_MANIFEST_SCHEMA: Record<keyof IdentityManifest, FieldRule> = {
  name: { type: 'string', required: true, minLength: 1 },
  tagline: { type: 'string', required: true, minLength: 1 },
  description: { type: 'string', required: true, minLength: 1 },
  roleAffinity: {
    type: 'string[]',
    required: true,
    minLength: 1,
    perItemValidator: (value) =>
      VALID_ROLES.includes(value as IdentityRole)
        ? true
        : `must be one of: ${VALID_ROLES.join(', ')}`,
  },
}

const CROSS_FIELD_RULES: CrossFieldRule[] = [
  {
    field: 'name',
    check: (raw, { expectedName }) => {
      if (typeof raw['name'] !== 'string') return true
      return raw['name'] === expectedName ? true : `must match directory name '${expectedName}'`
    },
  },
]

export class IdentityManifestValidator {
  validate(raw: unknown, expectedName: string): IdentityValidationResult {
    if (typeof raw !== 'object' || raw === null) {
      return {
        ok: false,
        errors: [{ field: 'root', message: 'must be a JSON object' }],
      }
    }

    const obj = raw as Record<string, unknown>
    const errors: IdentityValidationError[] = []

    for (const [field, rule] of Object.entries(IDENTITY_MANIFEST_SCHEMA)) {
      const fieldErrors = this.checkField(field, rule, obj[field])
      errors.push(...fieldErrors)
    }

    for (const crossRule of CROSS_FIELD_RULES) {
      const result = crossRule.check(obj, { expectedName })
      if (result !== true) {
        errors.push({ field: crossRule.field, message: result })
      }
    }

    if (errors.length > 0) {
      return { ok: false, errors }
    }

    return { ok: true, manifest: obj as unknown as IdentityManifest }
  }

  private checkField(field: string, rule: FieldRule, value: unknown): IdentityValidationError[] {
    if (value === undefined || value === null) {
      if (rule.required) return [{ field, message: 'is required' }]
      return []
    }

    if (rule.type === 'string') {
      return this.checkStringField(field, rule, value)
    }

    return this.checkStringArrayField(field, rule, value)
  }

  private checkStringField(
    field: string,
    rule: FieldRule,
    value: unknown,
  ): IdentityValidationError[] {
    if (typeof value !== 'string') {
      return [{ field, message: 'must be a string' }]
    }
    if (rule.minLength !== undefined && value.length < rule.minLength) {
      const noun = rule.minLength === 1 ? 'character' : 'characters'
      return [{ field, message: `must be at least ${rule.minLength} ${noun}` }]
    }
    return []
  }

  private checkStringArrayField(
    field: string,
    rule: FieldRule,
    value: unknown,
  ): IdentityValidationError[] {
    if (!Array.isArray(value)) {
      return [{ field, message: 'must be an array' }]
    }
    const errors: IdentityValidationError[] = []
    if (rule.minLength !== undefined && value.length < rule.minLength) {
      const noun = rule.minLength === 1 ? 'item' : 'items'
      errors.push({ field, message: `must contain at least ${rule.minLength} ${noun}` })
    }
    if (rule.perItemValidator) {
      for (let i = 0; i < value.length; i++) {
        const item = value[i]
        if (typeof item !== 'string') {
          errors.push({ field: `${field}[${i}]`, message: 'must be a string' })
          continue
        }
        const result = rule.perItemValidator(item)
        if (result !== true) {
          errors.push({ field: `${field}[${i}]`, message: result })
        }
      }
    }
    return errors
  }
}
