import { describe, it, before, after } from 'node:test'
import assert from 'node:assert'
import { existsSync, readdirSync, mkdirSync, rmSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

import { Wire } from '@/wire/wire.js'
import { StepLoop } from '@core/loop/step_loop.js'

const REPO_ROOT = resolve(import.meta.dirname, '..', '..')

function makeForeignProjectDir(): string {
  const base = join(
    tmpdir(),
    `foreign_project_${Date.now()}_${Math.random().toString(36).slice(2)}`,
  )
  mkdirSync(base, { recursive: true })
  return base
}

function normalize(p: string): string {
  return realpathSync(p)
}

describe('Cross-project execution (CLI launched from outside the package repo)', () => {
  let foreignDir: string
  let originalCwd: string

  before(() => {
    foreignDir = makeForeignProjectDir()
    originalCwd = process.cwd()
  })

  after(() => {
    process.chdir(originalCwd)
    rmSync(foreignDir, { recursive: true, force: true })
  })

  it('runtime home stays anchored to the package, not the project cwd', () => {
    process.chdir(foreignDir)
    const wire = new Wire()

    assert.strictEqual(
      wire.paths.runtimeHome,
      REPO_ROOT,
      'runtime home should be the package repo, not cwd',
    )
    assert.strictEqual(
      normalize(wire.paths.projectTarget),
      normalize(foreignDir),
      'project target should be the cwd (foreign project)',
    )
  })

  it('config, identities, and sessions all live inside the runtime home', () => {
    process.chdir(foreignDir)
    const wire = new Wire()

    assert.strictEqual(wire.paths.configPath, join(REPO_ROOT, 'config.json'))
    assert.strictEqual(wire.paths.identitiesDir, join(REPO_ROOT, 'identities'))
    assert.strictEqual(wire.paths.sessionsDir, join(REPO_ROOT, 'sessions'))
    assert.strictEqual(wire.paths.envFile, join(REPO_ROOT, '.env'))

    assert.strictEqual(wire.config.get('identitiesDir'), join(REPO_ROOT, 'identities'))
    assert.strictEqual(wire.config.get('sessionsDir'), join(REPO_ROOT, 'sessions'))
  })

  it('does not expose a logsDir on the paths port', () => {
    process.chdir(foreignDir)
    const wire = new Wire()

    assert.strictEqual(
      (wire.paths as unknown as Record<string, unknown>)['logsDir'],
      undefined,
      'logsDir was removed from RuntimePaths — tracing lives under sessionsDir',
    )
    assert.ok(typeof wire.config.get('defaultModelId') === 'string', 'config is accessible')
  })

  it('does not write any runtime file inside the foreign project', () => {
    process.chdir(foreignDir)
    const wire = new Wire()
    const runtime = wire.createRuntime()

    new StepLoop(runtime)

    const foreignEntries = readdirSync(foreignDir)
    assert.deepStrictEqual(
      foreignEntries,
      [],
      `foreign project dir should be empty, found: ${foreignEntries.join(', ')}`,
    )
    assert.ok(!existsSync(join(foreignDir, 'config.json')), 'no config.json in foreign project')
    assert.ok(!existsSync(join(foreignDir, 'identities')), 'no identities/ in foreign project')
    assert.ok(!existsSync(join(foreignDir, 'sessions')), 'no sessions/ in foreign project')
    assert.ok(!existsSync(join(foreignDir, 'logs')), 'no logs/ in foreign project')
  })
})
