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
      'openaiApiKey',
      'openaiBaseUrl',
      'identitiesDir',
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

  it('loads logger config from file', () => {
    const path = join(tmpdir(), `config_logger_test_${Date.now()}.json`)
    writeFileSync(
      path,
      JSON.stringify({ logger: { console: { silent: true }, jsonl: { silent: false } } }),
    )

    const cs = new DefaultConfigService(PATHS, undefined, path)
    const lc = cs.get('logger')
    assert.ok(lc !== undefined)
    assert.strictEqual(lc?.console?.silent, true)
    assert.strictEqual(lc?.jsonl?.silent, false)

    unlinkSync(path)
  })
})
