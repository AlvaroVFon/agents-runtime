import { describe, it } from 'node:test'
import assert from 'node:assert'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'

describe('RuntimePaths interface', () => {
  it('defines the contract for runtime vs project path resolution', () => {
    const paths: RuntimePaths = {
      runtimeHome: '/runtime',
      projectTarget: '/cwd',
      configPath: '/runtime/config.json',
      identitiesDir: '/runtime/identities',
      sessionsDir: '/runtime/sessions',
      logsDir: '/runtime/logs',
      envFile: '/runtime/.env',
    }
    assert.strictEqual(paths.runtimeHome, '/runtime')
    assert.strictEqual(paths.projectTarget, '/cwd')
    assert.strictEqual(paths.configPath, '/runtime/config.json')
    assert.strictEqual(paths.identitiesDir, '/runtime/identities')
    assert.strictEqual(paths.sessionsDir, '/runtime/sessions')
    assert.strictEqual(paths.logsDir, '/runtime/logs')
    assert.strictEqual(paths.envFile, '/runtime/.env')
  })
})
