import { describe, it } from 'node:test'
import assert from 'node:assert'
import { writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import type { Config } from '@core/config/config_interface.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'

const PATHS = new FilePaths()

describe('DefaultConfigService', () => {
  it('returns default values when no file or overrides', () => {
    const cs = new DefaultConfigService(PATHS)
    const keys: Array<keyof Config> = [
      'defaultModelId',
      'maxIterations',
      'sessionsDir',
      'ollamaBaseUrl',
      'openaiApiKey',
      'bashDefaultTimeout',
      'bashMaxTimeout',
      'bashMaxBuffer',
      'eventStoreMax',
      'eventBusMaxListeners',
      'historyPath',
      'identitiesDir',
      'logsDir',
    ]
    for (const key of keys) {
      assert.ok(cs.get(key) !== undefined, `${key} should be defined`)
    }
  })

  it('overrides defaults from config file', () => {
    const path = join(tmpdir(), `config_test_${Date.now()}.json`)
    writeFileSync(path, JSON.stringify({ defaultModelId: 'test-model', maxIterations: 5 }))

    const cs = new DefaultConfigService(PATHS, undefined, path)
    assert.strictEqual(cs.get('defaultModelId'), 'test-model')
    assert.strictEqual(cs.get('maxIterations'), 5)
    assert.strictEqual(cs.get('sessionsDir'), PATHS.sessionsDir)

    unlinkSync(path)
  })

  it('overrides file values with constructor overrides', () => {
    const path = join(tmpdir(), `config_test_${Date.now()}.json`)
    writeFileSync(path, JSON.stringify({ defaultModelId: 'from-file', maxIterations: 10 }))

    const cs = new DefaultConfigService(
      PATHS,
      { defaultModelId: 'from-override', maxIterations: 20 },
      path,
    )
    assert.strictEqual(cs.get('defaultModelId'), 'from-override')
    assert.strictEqual(cs.get('maxIterations'), 20)

    unlinkSync(path)
  })

  it('getAll returns a frozen snapshot of all values', () => {
    const cs = new DefaultConfigService(PATHS, { defaultModelId: 'test-model' })
    const all = cs.getAll()
    assert.strictEqual(all.defaultModelId, 'test-model')
    assert.ok(typeof all.maxIterations === 'number')
  })

  it('handles missing config file gracefully', () => {
    const cs = new DefaultConfigService(PATHS, undefined, '/nonexistent/config.json')
    assert.strictEqual(cs.get('defaultModelId'), 'deepseek-v4-flash')
  })

  it('handles invalid JSON file gracefully', () => {
    const path = join(tmpdir(), `config_test_bad_${Date.now()}.json`)
    writeFileSync(path, 'not valid json')

    const cs = new DefaultConfigService(PATHS, undefined, path)
    assert.strictEqual(cs.get('defaultModelId'), 'deepseek-v4-flash')

    unlinkSync(path)
  })

  it('allows empty string overrides for optional fields', () => {
    const cs = new DefaultConfigService(PATHS, { openaiApiKey: '' })
    assert.strictEqual(cs.get('openaiApiKey'), '')
  })

  it('configure replaces config with new values', () => {
    const cs = new DefaultConfigService(PATHS)
    cs.configure({ defaultModelId: 'after-configure' })
    assert.strictEqual(cs.get('defaultModelId'), 'after-configure')
  })

  it('configure keeps defaults for unspecified keys', () => {
    const cs = new DefaultConfigService(PATHS)
    cs.configure({ defaultModelId: 'new-model' })
    assert.strictEqual(cs.get('defaultModelId'), 'new-model')
    assert.ok(typeof cs.get('maxIterations') === 'number')
  })

  it('configure with configPath loads from file', () => {
    const path = join(tmpdir(), `config_test_reconf_${Date.now()}.json`)
    writeFileSync(path, JSON.stringify({ defaultModelId: 'from-reconfigure' }))

    const cs = new DefaultConfigService(PATHS)
    cs.configure(undefined, path)
    assert.strictEqual(cs.get('defaultModelId'), 'from-reconfigure')

    unlinkSync(path)
  })
})
