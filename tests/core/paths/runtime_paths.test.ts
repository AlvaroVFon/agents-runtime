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
      envFile: '/runtime/.env',
    }
    assert.strictEqual(paths.runtimeHome, '/runtime')
    assert.strictEqual(paths.projectTarget, '/cwd')
    assert.strictEqual(paths.configPath, '/runtime/config.json')
    assert.strictEqual(paths.identitiesDir, '/runtime/identities')
    assert.strictEqual(paths.sessionsDir, '/runtime/sessions')
    assert.strictEqual(paths.envFile, '/runtime/.env')
  })

  it('has no logsDir field — tracing lives under sessionsDir', () => {
    const paths: RuntimePaths = {
      runtimeHome: '/r',
      projectTarget: '/c',
      configPath: '/r/config.json',
      identitiesDir: '/r/identities',
      sessionsDir: '/r/sessions',
      envFile: '/r/.env',
    }
    assert.strictEqual((paths as unknown as Record<string, unknown>)['logsDir'], undefined)
  })
})
