import { describe, it } from 'node:test'
import assert from 'node:assert'

import { IdentityManifestValidator } from '@/adapters/identities/identity_manifest_validator.js'

const validator = new IdentityManifestValidator()

const valid = {
  name: 'foo',
  tagline: 'short pitch',
  description: 'longer description',
  roleAffinity: ['builder'],
}

describe('IdentityManifestValidator', () => {
  describe('valid objects', () => {
    it('returns ok with manifest for a valid object', () => {
      const result = validator.validate(valid, 'foo')
      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.deepStrictEqual(result.manifest, valid)
      }
    })

    it('accepts all valid role values', () => {
      const roles = ['planner', 'builder', 'explorer', 'general', 'reviewer']
      for (const role of roles) {
        const result = validator.validate({ ...valid, roleAffinity: [role] }, 'foo')
        assert.strictEqual(result.ok, true, `expected role '${role}' to be valid`)
      }
    })

    it('accepts multiple roles in roleAffinity', () => {
      const result = validator.validate({ ...valid, roleAffinity: ['builder', 'reviewer'] }, 'foo')
      assert.strictEqual(result.ok, true)
    })
  })

  describe('root object shape', () => {
    it('rejects null', () => {
      const result = validator.validate(null, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'root'))
      }
    })

    it('rejects non-object values', () => {
      assert.strictEqual(validator.validate('string', 'foo').ok, false)
      assert.strictEqual(validator.validate(42, 'foo').ok, false)
      assert.strictEqual(validator.validate([], 'foo').ok, false)
    })
  })

  describe('name field', () => {
    it('rejects when name field is missing', () => {
      const result = validator.validate({ ...valid, name: undefined }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'name'))
      }
    })

    it('rejects when name is null', () => {
      const result = validator.validate({ ...valid, name: null }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when name is not a string', () => {
      const result = validator.validate({ ...valid, name: 42 }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when name is empty string', () => {
      const result = validator.validate({ ...valid, name: '' }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when name does not match expectedName (cross-field rule)', () => {
      const result = validator.validate(valid, 'bar')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        const nameError = result.errors.find((e) => e.field === 'name')
        assert.ok(nameError)
        assert.ok(nameError!.message.includes('bar'))
      }
    })

    it('does not double-report when name is missing AND would not match', () => {
      const result = validator.validate({ ...valid, name: undefined }, 'bar')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        const nameErrors = result.errors.filter((e) => e.field === 'name')
        assert.strictEqual(
          nameErrors.length,
          1,
          'should only report missing name, not also the mismatch',
        )
      }
    })
  })

  describe('tagline field', () => {
    it('rejects when tagline is missing', () => {
      const result = validator.validate({ ...valid, tagline: undefined }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'tagline'))
      }
    })

    it('rejects when tagline is not a string', () => {
      const result = validator.validate({ ...valid, tagline: 42 }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when tagline is empty string', () => {
      const result = validator.validate({ ...valid, tagline: '' }, 'foo')
      assert.strictEqual(result.ok, false)
    })
  })

  describe('description field', () => {
    it('rejects when description is missing', () => {
      const result = validator.validate({ ...valid, description: undefined }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'description'))
      }
    })

    it('rejects when description is not a string', () => {
      const result = validator.validate({ ...valid, description: 42 }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when description is empty string', () => {
      const result = validator.validate({ ...valid, description: '' }, 'foo')
      assert.strictEqual(result.ok, false)
    })
  })

  describe('roleAffinity field', () => {
    it('rejects when roleAffinity is missing', () => {
      const result = validator.validate({ ...valid, roleAffinity: undefined }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when roleAffinity is not an array', () => {
      const result = validator.validate({ ...valid, roleAffinity: 'builder' }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects when roleAffinity is empty', () => {
      const result = validator.validate({ ...valid, roleAffinity: [] }, 'foo')
      assert.strictEqual(result.ok, false)
    })

    it('rejects invalid role values with index in field name', () => {
      const result = validator.validate({ ...valid, roleAffinity: ['wizard'] }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'roleAffinity[0]'))
      }
    })

    it('rejects when an array element is not a string', () => {
      const result = validator.validate({ ...valid, roleAffinity: ['builder', 42] }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.errors.some((e) => e.field === 'roleAffinity[1]'))
      }
    })

    it('rejects when multiple items are invalid', () => {
      const result = validator.validate({ ...valid, roleAffinity: ['wizard', 'sorcerer'] }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        const indexErrors = result.errors.filter((e) => e.field.startsWith('roleAffinity['))
        assert.strictEqual(indexErrors.length, 2)
      }
    })
  })

  describe('aggregated errors', () => {
    it('reports multiple field errors in a single result', () => {
      const result = validator.validate({ name: 'foo' }, 'foo')
      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        const fields = result.errors.map((e) => e.field)
        assert.ok(fields.includes('tagline'))
        assert.ok(fields.includes('description'))
        assert.ok(fields.includes('roleAffinity'))
      }
    })
  })
})
